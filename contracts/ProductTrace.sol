// SPDX-License-Identifier: MIT
pragma solidity ^0.6.10;
pragma experimental ABIEncoderV2;

/**
 * @title ProductTrace
 * @notice 自贸港跨境商品溯源与存证合约（FISCO BCOS 2.x / EVM 兼容）
 *
 * 联盟治理：三个机构各运行一个节点，共同维护同一条群组账本
 *   - brand    品牌方（发起方）：商品备案、海外启运
 *   - port     港口运营方：到港申报、保税仓储、上架销售
 *   - customs  海关监管方：海关查验、海关放行
 *
 * 业务规则：
 *   1. 商品按 7 个环节严格顺序上链，不可跳步、不可重复；
 *   2. 每个环节只有责任机构可以写入，写入地址即链上签名身份；
 *   3. 单据只上传 SHA-256 摘要，原文留在链下，实现“数据可用不可见”；
 *   4. 存证记录一经写入不可修改，可通过哈希反查验真。
 *
 * 说明：为兼容 Solidity 0.6 的栈深度限制，商品扩展字段以 JSON 字符串
 * meta 上链，核心字段（编号、名称、品牌）单独建索引。
 */
contract ProductTrace {
    // ---------------------------------------------------------------------
    // 数据结构
    // ---------------------------------------------------------------------

    struct Document {
        string name;  // 单据名称
        string hash;  // SHA-256 摘要（64 位小写 hex）
    }

    struct TraceEvent {
        string step;          // REGISTER / SHIP / ARRIVE / INSPECT / RELEASE / WAREHOUSE / SHELF
        string orgId;         // 责任机构
        string operatorName;  // 操作人
        string location;      // 发生地点
        uint256 time;         // 业务发生时间
        string detail;        // 环节说明
        address signer;       // 上链账户地址
        Document[] documents; // 单据摘要
    }

    struct Product {
        string productId;
        string name;
        string brand;
        string meta;          // JSON：原产地、批次、HS 编码、规格、数量、进口商等
        string status;
        uint256 registeredAt;
        bool exists;
        TraceEvent[] events;
    }

    struct Notarization {
        string hash;
        string docType;
        string fileName;
        string memo;
        string orgId;
        address issuer;
        uint256 time;
    }

    // ---------------------------------------------------------------------
    // 状态变量
    // ---------------------------------------------------------------------

    address public owner;
    mapping(address => string) public orgOf;

    mapping(bytes32 => Product) private products;
    mapping(bytes32 => uint256) private notarizationIndex; // hash => index + 1
    Notarization[] private notarizations;

    uint256 public productCount;

    // ---------------------------------------------------------------------
    // 事件
    // ---------------------------------------------------------------------

    event OrgConfigured(address indexed account, string orgId);
    event ProductRegistered(string productId, string name, address indexed signer);
    event ProductEventAdded(string productId, string step, address indexed signer, uint256 time);
    event DocumentAttached(string productId, uint256 eventIndex, string hash);
    event DocumentNotarized(string hash, string docType, address indexed signer);

    // ---------------------------------------------------------------------
    // 修饰器
    // ---------------------------------------------------------------------

    modifier onlyOwner() {
        require(msg.sender == owner, "ProductTrace: caller is not the owner");
        _;
    }

    modifier onlyOrg(string memory expectedOrg) {
        require(
            keccak256(bytes(orgOf[msg.sender])) == keccak256(bytes(expectedOrg)),
            "ProductTrace: caller is not the responsible org"
        );
        _;
    }

    // ---------------------------------------------------------------------
    // 联盟治理
    // ---------------------------------------------------------------------

    constructor() public {
        owner = msg.sender;
    }

    /// @notice 由部署者把机构账户加入联盟并绑定机构标识
    function configureOrg(address account, string memory orgId) public onlyOwner {
        require(account != address(0), "ProductTrace: zero address");
        orgOf[account] = orgId;
        emit OrgConfigured(account, orgId);
    }

    // ---------------------------------------------------------------------
    // 商品备案与流转
    // ---------------------------------------------------------------------

    /// @notice 品牌方备案商品，同时写入首个 REGISTER 环节
    function registerProduct(
        string memory productId,
        string memory name,
        string memory brand,
        string memory meta
    ) public onlyOrg("brand") returns (bool) {
        bytes32 key = keccak256(bytes(productId));
        require(bytes(productId).length > 0, "ProductTrace: empty productId");
        require(!products[key].exists, "ProductTrace: product already exists");

        Product storage p = products[key];
        p.productId = productId;
        p.name = name;
        p.brand = brand;
        p.meta = meta;
        p.status = "已备案";
        p.registeredAt = block.timestamp;
        p.exists = true;

        _appendSystemEvent(p, "REGISTER", "brand", "海外原产地", block.timestamp, "品牌方提交商品、批次、原产地与报关要素，完成链上备案");

        productCount += 1;
        emit ProductRegistered(productId, name, msg.sender);
        return true;
    }

    /// @notice 按顺序追加流转环节，责任机构必须匹配
    function addEvent(
        string memory productId,
        string memory step,
        string memory operatorName,
        string memory location,
        string memory detail
    ) public returns (uint256) {
        bytes32 key = keccak256(bytes(productId));
        Product storage p = products[key];
        require(p.exists, "ProductTrace: product not found");

        uint8 index = _stepIndex(step);
        require(index < 7, "ProductTrace: unknown step");
        require(p.events.length == index, "ProductTrace: step out of order");
        require(
            keccak256(bytes(orgOf[msg.sender])) == keccak256(bytes(_stepOrg(index))),
            "ProductTrace: caller is not the responsible org"
        );

        p.events.push();
        TraceEvent storage ev = p.events[p.events.length - 1];
        ev.step = step;
        ev.orgId = _stepOrg(index);
        ev.operatorName = operatorName;
        ev.location = location;
        ev.time = block.timestamp;
        ev.detail = detail;
        ev.signer = msg.sender;

        p.status = _stepStatus(index);

        emit ProductEventAdded(productId, step, msg.sender, block.timestamp);
        return p.events.length - 1;
    }

    /// @notice 为指定环节补充单据摘要，仅该环节责任机构可写入
    function addDocument(
        string memory productId,
        uint256 eventIndex,
        string memory name,
        string memory hash
    ) public {
        Product storage p = products[keccak256(bytes(productId))];
        require(p.exists, "ProductTrace: product not found");
        require(eventIndex < p.events.length, "ProductTrace: event index out of range");
        require(bytes(hash).length == 64, "ProductTrace: hash must be SHA-256 hex");

        TraceEvent storage ev = p.events[eventIndex];
        require(
            keccak256(bytes(orgOf[msg.sender])) == keccak256(bytes(ev.orgId)),
            "ProductTrace: caller is not the responsible org"
        );

        ev.documents.push();
        Document storage d = ev.documents[ev.documents.length - 1];
        d.name = name;
        d.hash = hash;

        emit DocumentAttached(productId, eventIndex, hash);
    }

    // ---------------------------------------------------------------------
    // 单据存证与验真
    // ---------------------------------------------------------------------

    /// @notice 任意联盟机构可对单据摘要存证；同一摘要只允许存证一次
    function notarize(
        string memory hash,
        string memory docType,
        string memory fileName,
        string memory memo
    ) public returns (uint256) {
        require(bytes(orgOf[msg.sender]).length > 0, "ProductTrace: caller is not a consortium org");
        require(bytes(hash).length == 64, "ProductTrace: hash must be SHA-256 hex");

        bytes32 key = keccak256(bytes(hash));
        require(notarizationIndex[key] == 0, "ProductTrace: hash already notarized");

        notarizations.push();
        Notarization storage n = notarizations[notarizations.length - 1];
        n.hash = hash;
        n.docType = docType;
        n.fileName = fileName;
        n.memo = memo;
        n.orgId = orgOf[msg.sender];
        n.issuer = msg.sender;
        n.time = block.timestamp;

        notarizationIndex[key] = notarizations.length;

        emit DocumentNotarized(hash, docType, msg.sender);
        return notarizations.length - 1;
    }

    /// @notice 通过摘要验真，exists 为 true 时 index 为链上存证下标
    function verifyHash(string memory hash) public view returns (bool exists, uint256 index) {
        uint256 stored = notarizationIndex[keccak256(bytes(hash))];
        if (stored == 0) {
            return (false, 0);
        }
        return (true, stored - 1);
    }

    // ---------------------------------------------------------------------
    // 查询（拆分返回值，避免栈深度超限）
    // ---------------------------------------------------------------------

    function productExists(string memory productId) public view returns (bool) {
        return products[keccak256(bytes(productId))].exists;
    }

    function getEventCount(string memory productId) public view returns (uint256) {
        return products[keccak256(bytes(productId))].events.length;
    }

    function getProduct(string memory productId)
        public
        view
        returns (
            string memory name,
            string memory brand,
            string memory meta,
            string memory status,
            uint256 registeredAt,
            uint256 eventCount
        )
    {
        Product storage p = products[keccak256(bytes(productId))];
        require(p.exists, "ProductTrace: product not found");
        return (p.name, p.brand, p.meta, p.status, p.registeredAt, p.events.length);
    }

    function getEventCore(string memory productId, uint256 index)
        public
        view
        returns (
            string memory step,
            string memory orgId,
            string memory location,
            uint256 time,
            address signer,
            uint256 documentCount
        )
    {
        Product storage p = products[keccak256(bytes(productId))];
        require(p.exists, "ProductTrace: product not found");
        require(index < p.events.length, "ProductTrace: event index out of range");
        TraceEvent storage ev = p.events[index];
        return (ev.step, ev.orgId, ev.location, ev.time, ev.signer, ev.documents.length);
    }

    function getEventDetail(string memory productId, uint256 index)
        public
        view
        returns (string memory operatorName, string memory detail)
    {
        Product storage p = products[keccak256(bytes(productId))];
        require(p.exists, "ProductTrace: product not found");
        require(index < p.events.length, "ProductTrace: event index out of range");
        TraceEvent storage ev = p.events[index];
        return (ev.operatorName, ev.detail);
    }

    function getDocument(string memory productId, uint256 eventIndex, uint256 docIndex)
        public
        view
        returns (string memory name, string memory hash)
    {
        Product storage p = products[keccak256(bytes(productId))];
        require(p.exists, "ProductTrace: product not found");
        require(eventIndex < p.events.length, "ProductTrace: event index out of range");
        TraceEvent storage ev = p.events[eventIndex];
        require(docIndex < ev.documents.length, "ProductTrace: document index out of range");
        Document storage d = ev.documents[docIndex];
        return (d.name, d.hash);
    }

    function getNotarizationCount() public view returns (uint256) {
        return notarizations.length;
    }

    function getNotarization(uint256 index)
        public
        view
        returns (
            string memory hash,
            string memory docType,
            string memory fileName,
            string memory memo,
            string memory orgId,
            address issuer,
            uint256 time
        )
    {
        require(index < notarizations.length, "ProductTrace: notarization index out of range");
        Notarization storage n = notarizations[index];
        return (n.hash, n.docType, n.fileName, n.memo, n.orgId, n.issuer, n.time);
    }

    // ---------------------------------------------------------------------
    // 内部方法
    // ---------------------------------------------------------------------

    function _appendSystemEvent(
        Product storage p,
        string memory step,
        string memory orgId,
        string memory location,
        uint256 time,
        string memory detail
    ) private {
        p.events.push();
        TraceEvent storage ev = p.events[p.events.length - 1];
        ev.step = step;
        ev.orgId = orgId;
        ev.operatorName = "system";
        ev.location = location;
        ev.time = time;
        ev.detail = detail;
        ev.signer = msg.sender;
    }

    function _stepIndex(string memory step) private pure returns (uint8) {
        bytes32 h = keccak256(bytes(step));
        if (h == keccak256(bytes("REGISTER"))) return 0;
        if (h == keccak256(bytes("SHIP"))) return 1;
        if (h == keccak256(bytes("ARRIVE"))) return 2;
        if (h == keccak256(bytes("INSPECT"))) return 3;
        if (h == keccak256(bytes("RELEASE"))) return 4;
        if (h == keccak256(bytes("WAREHOUSE"))) return 5;
        if (h == keccak256(bytes("SHELF"))) return 6;
        return 255;
    }

    function _stepOrg(uint8 index) private pure returns (string memory) {
        if (index == 0 || index == 1) return "brand";
        if (index == 2 || index == 5 || index == 6) return "port";
        return "customs";
    }

    function _stepStatus(uint8 index) private pure returns (string memory) {
        if (index == 0) return "已备案";
        if (index == 1) return "在途";
        if (index == 2) return "已申报";
        if (index == 3) return "查验中";
        if (index == 4) return "已放行";
        if (index == 5) return "保税仓储";
        return "在售";
    }
}

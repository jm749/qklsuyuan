import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import ProductsPage from './pages/ProductsPage.jsx';
import ProductDetailPage from './pages/ProductDetailPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import FlowPage from './pages/FlowPage.jsx';
import NotarizationsPage from './pages/NotarizationsPage.jsx';
import ExplorerPage from './pages/ExplorerPage.jsx';
import NodesPage from './pages/NodesPage.jsx';
import PublicTracePage from './pages/PublicTracePage.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/trace/:id" element={<PublicTracePage />} />
      <Route path="/" element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="products/:id" element={<ProductDetailPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="flow" element={<FlowPage />} />
        <Route path="notarizations" element={<NotarizationsPage />} />
        <Route path="explorer" element={<ExplorerPage />} />
        <Route path="nodes" element={<NodesPage />} />
      </Route>
    </Routes>
  );
}

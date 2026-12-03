import { BrowserRouter, Navigate, Outlet, Route, Routes, useParams } from "react-router-dom";
import Home from "../app/page";
import ManagePage from "../app/manage/page";
import VisitRequestPage from "../app/visit-request/page";
import PublicProductPage from "../app/products/[productId]/page";
import DashboardShell from "./components/dashboard/DashboardShell";
import DashboardOverview from "./components/dashboard/DashboardOverview";
import ManagementPage from "./components/dashboard/ManagementPage";

function Dashboard({ role }: { role: "admin" | "jeweller" }) {
  return <DashboardShell role={role}><Outlet /></DashboardShell>;
}
function Section({ role }: { role: "admin" | "jeweller" }) {
  const { section = "" } = useParams();
  return <ManagementPage role={role} section={section} />;
}
export default function App() {
  return <BrowserRouter><Routes>
    <Route path="/" element={<Home />} />
    <Route path="/manage" element={<ManagePage />} />
    <Route path="/visit-request" element={<VisitRequestPage />} />
    <Route path="/products/:productId" element={<PublicProductPage />} />
    <Route path="/jeweller/images" element={<Navigate to="/jeweller/dashboard/images" replace />} />
    {(["admin", "jeweller"] as const).map(role => <Route key={role} path={`/${role}/dashboard`} element={<Dashboard role={role} />}>
      <Route index element={<DashboardOverview role={role} />} />
      <Route path=":section" element={<Section role={role} />} />
    </Route>)}
    <Route path="*" element={<main className="p-8"><h1>Page not found</h1><a href="/">Return to sign in</a></main>} />
  </Routes></BrowserRouter>;
}

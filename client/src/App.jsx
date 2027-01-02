import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './components/AppLayout.jsx'
import { AuthProvider, useAuth } from './hooks/useAuth.jsx'
import BrandsPage from './pages/BrandsPage.jsx'
import ClientDetailsPage from './pages/ClientDetailsPage.jsx'
import ClientPaymentDetailsPage from './pages/ClientPaymentDetailsPage.jsx'
import ClientProfilePage from './pages/ClientProfilePage.jsx'
import ClientsPage from './pages/ClientsPage.jsx'
import ClientsSectionPage from './pages/ClientsSectionPage.jsx'
import ClientStatusPage from './pages/ClientStatusPage.jsx'
import AccumulatedRevenuePage from './pages/AccumulatedRevenuePage.jsx'
import AffSystemsPage from './pages/AffSystemsPage.jsx'
import ComingSoonPage from './pages/ComingSoonPage.jsx'
import ConfigurationsPage from './pages/ConfigurationsPage.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import DealAccumulatedPage from './pages/DealAccumulatedPage.jsx'
import DealInvoicePage from './pages/DealInvoicePage.jsx'
import DealsPage from './pages/DealsPage.jsx'
import FixFeeSectionPage from './pages/FixFeeSectionPage.jsx'
import FixFeesPage from './pages/FixFeesPage.jsx'
import ForInvoicesPage from './pages/ForInvoicesPage.jsx'
import InvitePage from './pages/InvitePage.jsx'
import InvoiceStatusPage from './pages/InvoiceStatusPage.jsx'
import InvoicesPage from './pages/InvoicesPage.jsx'
import InvoicingPage from './pages/InvoicingPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import ManagersPage from './pages/ManagersPage.jsx'
import MonthClosurePage from './pages/MonthClosurePage.jsx'
import NewDealsPage from './pages/NewDealsPage.jsx'
import OurInvoicePage from './pages/OurInvoicePage.jsx'
import OurInvoicesListPage from './pages/OurInvoicesListPage.jsx'
import OurInvoicesPage from './pages/OurInvoicesPage.jsx'
import PaymentDetailsPage from './pages/PaymentDetailsPage.jsx'
import PaymentsPage from './pages/PaymentsPage.jsx'
import PaymentsSectionPage from './pages/PaymentsSectionPage.jsx'
import ProformaPage from './pages/ProformaPage.jsx'
import ReportsPage from './pages/ReportsPage.jsx'
import RevenueMonthClosurePage from './pages/RevenueMonthClosurePage.jsx'
import RevenuePage from './pages/RevenuePage.jsx'
import RevenueSectionPage from './pages/RevenueSectionPage.jsx'
import SetPasswordPage from './pages/SetPasswordPage.jsx'
import TalentsBrandsPage from './pages/TalentsBrandsPage.jsx'
import TalentsClientsPage from './pages/TalentsClientsPage.jsx'
import TalentsInvoicePage from './pages/TalentsInvoicePage.jsx'
import TalentsInvoicesPage from './pages/TalentsInvoicesPage.jsx'
import TalentsSectionPage from './pages/TalentsSectionPage.jsx'

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return null
  if (!user) return <Navigate to="/login" replace />
  return children
}

// Only guards the UI: the server checks the role itself.
function AdminRoute({ children }) {
  const { user } = useAuth()
  if (user.role !== 'admin') return <Navigate to="/app" replace />
  return children
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<ComingSoonPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/set-password" element={<SetPasswordPage />} />
          <Route path="/invite" element={<InvitePage />} />
          <Route path="/app/invoicing/invoices/:id" element={<ProtectedRoute><ProformaPage /></ProtectedRoute>} />
          <Route path="/app/our-invoices/invoices/:id" element={<ProtectedRoute><OurInvoicePage /></ProtectedRoute>} />
          <Route path="/app/our-invoices/fix-fee-invoices/:id" element={<ProtectedRoute><ProformaPage backTo="/app/our-invoices/invoices" /></ProtectedRoute>} />
          <Route path="/app/deal-invoices/:id" element={<ProtectedRoute><DealInvoicePage /></ProtectedRoute>} />
          <Route path="/app/talents/invoices/:id" element={<ProtectedRoute><TalentsInvoicePage /></ProtectedRoute>} />
          <Route path="/app" element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
            <Route index element={<DashboardPage />} />
            <Route path="clients" element={<ClientsSectionPage />}>
              <Route index element={<ClientsPage />} />
              <Route path="fraud" element={<ClientStatusPage key="fraud" status="fraud" title="Fraud" />} />
              <Route path="stopped" element={<ClientStatusPage key="stopped" status="stopped" title="Stopped" />} />
            </Route>
            <Route path="clients/:id" element={<ClientProfilePage />}>
              <Route index element={<Navigate to="details" replace />} />
              <Route path="details" element={<ClientDetailsPage />} />
              <Route path="payment-details" element={<ClientPaymentDetailsPage />} />
            </Route>
            <Route path="brands" element={<BrandsPage />} />
            <Route path="brands/deals" element={<DealsPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="invoicing" element={<InvoicingPage />}>
              <Route index element={<Navigate to="fix-fees" replace />} />
              <Route path="fix-fees" element={<FixFeesPage key="aff" />} />
              <Route path="month-closure" element={<MonthClosurePage />} />
              <Route path="for-invoices" element={<ForInvoicesPage />} />
              <Route path="invoices" element={<InvoicesPage />} />
              <Route path="sent" element={<InvoiceStatusPage key="aff-sent" status="sent" />} />
              <Route path="received" element={<InvoiceStatusPage key="aff-received" status="received" />} />
            </Route>
            <Route path="our-invoices" element={<OurInvoicesPage />}>
              <Route index element={<Navigate to="revenue" replace />} />
              <Route path="revenue" element={<RevenuePage />} />
              <Route path="fix-fees" element={<FixFeesPage key="our" ours />} />
              <Route path="accumulated" element={<AccumulatedRevenuePage />} />
              <Route path="invoices" element={<OurInvoicesListPage />} />
              <Route path="sent" element={<InvoiceStatusPage key="our-sent" ours status="sent" />} />
              <Route path="received" element={<InvoiceStatusPage key="our-received" ours status="received" />} />
            </Route>
            <Route path="revenue" element={<RevenueSectionPage />}>
              <Route index element={<Navigate to="month-closure" replace />} />
              <Route path="month-closure" element={<RevenueMonthClosurePage />} />
              <Route
                path="accumulated"
                element={(
                  <DealAccumulatedPage
                    key="revenue"
                    apiPath="/api/revenue/accumulated"
                    amountLabel="Amount"
                    backTo="/app/revenue/accumulated"
                    emptyText="Nothing accumulated yet. Use Accumulate in Month Closure to add revenue here."
                  />
                )}
              />
            </Route>
            <Route path="fix-fees" element={<FixFeeSectionPage />}>
              <Route index element={<Navigate to="new-deals" replace />} />
              <Route path="new-deals" element={<NewDealsPage />} />
              <Route
                path="accumulated"
                element={(
                  <DealAccumulatedPage
                    key="fix-fees"
                    apiPath="/api/fix-fees/accumulated"
                    amountLabel="Fix Fee"
                    backTo="/app/fix-fees/accumulated"
                    emptyText="Nothing accumulated yet. Use Accumulate in New Deals to add a Fix Fee here."
                  />
                )}
              />
            </Route>
            <Route path="payments" element={<PaymentsSectionPage />}>
              <Route index element={<Navigate to="invoices" replace />} />
              <Route path="invoices" element={<PaymentsPage key="generated" status="generated" />} />
              <Route path="sent" element={<PaymentsPage key="sent" status="sent" />} />
              <Route path="received" element={<PaymentsPage key="received" status="received" />} />
            </Route>
            <Route path="talents" element={<TalentsSectionPage />}>
              <Route index element={<Navigate to="balance-clients" replace />} />
              <Route path="balance-clients" element={<TalentsClientsPage />} />
              <Route path="balance-brands" element={<TalentsBrandsPage />} />
              <Route path="requested" element={<TalentsInvoicesPage key="requested" status="requested" />} />
              <Route path="paid" element={<TalentsInvoicesPage key="paid" status="paid" />} />
            </Route>
            <Route path="configurations" element={<AdminRoute><ConfigurationsPage /></AdminRoute>}>
              <Route index element={<Navigate to="managers" replace />} />
              <Route path="managers" element={<ManagersPage />} />
              <Route path="aff-systems" element={<AffSystemsPage />} />
              <Route path="payment-details" element={<PaymentDetailsPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

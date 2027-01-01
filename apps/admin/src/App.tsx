import { lazy } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  Outlet,
} from "react-router-dom";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@sports/ui";
import { Toaster } from "@sports/ui";
import Layout from "./components/layout";
import LoginPage from "./pages/login";
import ActivityPage from "./pages/activity";
import CertificatesPage from "./pages/certificates";
import ProgramsPage from "./pages/programs";
import { ProgramLayout } from "./pages/program/layout";
import { ScoresPage } from "./pages/program/scores";
import ParticipantsPage from "./pages/participants";
import SectionsPage from "./pages/sections/index";
import ProfilePage from "./pages/profile";
import { AuthProvider, ProtectedRoute } from "./lib/auth";
import EventsPage from "./pages/events";
import { SingleItemRegistrationsPage } from "./pages/items/single/registrations";
import { ItemReportsPage } from "./pages/items/single/reports";
import { SingleGroupItemRegistrationsPage } from "./pages/group-items/single/registrations";
import { NewGroupItemRegistrationPage } from "./pages/group-items/single/registrations/new";
import { GroupItemReportsPage } from "./pages/group-items/single/reports";
import { ItemEditPage } from "./pages/items/single/edit";
import { GroupItemEditPage } from "./pages/group-items/single/edit";
import { NewSectionPage } from "./pages/sections/new";
import { EditSectionPage } from "./pages/sections/edit";
import { EditParticipantsPage } from "./pages/participants/edit";
import { ImportParticipantsPage } from "./pages/participants/import";
import { CreateParticipantsPage } from "./pages/participants/new";
import EditEventsPage from "./pages/events/edit";
import NewEventsPage from "./pages/events/new";
import { SingleItemCertificatesPage } from "./pages/items/single/certificates";
import AdminsPage from "./pages/admins";
import Settings from "./pages/settings";
import EventSinglePage from "./pages/events/single";
import { NewRegistrationPage } from "./pages/items/single/registrations/new";
import { SingleGroupItemCertificatesPage } from "./pages/group-items/single/certificates";

// The PDF renderer is large, so it is only loaded with the pages that need it.
const RegistrationReportPage = lazy(() =>
  import("./pages/items/single/reports/registration-pdf").then((m) => ({
    default: m.RegistrationReportPage,
  }))
);
const ResultReportPage = lazy(() =>
  import("./pages/items/single/reports/result-pdf").then((m) => ({
    default: m.ResultReportPage,
  }))
);
const GroupRegistrationReportPage = lazy(() =>
  import("./pages/group-items/single/reports/registration-pdf").then((m) => ({
    default: m.GroupRegistrationReportPage,
  }))
);
const GroupResultReportPage = lazy(() =>
  import("./pages/group-items/single/reports/result-pdf").then((m) => ({
    default: m.GroupResultReportPage,
  }))
);

const queryClient: QueryClient = new QueryClient({
  // Programs, score sheets, entries and reports show the same things, so any
  // change can make every one of them outdated.
  mutationCache: new MutationCache({
    onSuccess: () => queryClient.invalidateQueries(),
  }),
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="light" storageKey="sports-admin-theme">
        <Router>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                element={
                  <ProtectedRoute>
                    <Layout />
                  </ProtectedRoute>
                }
              >
                <Route path="/" element={<ProgramsPage />} />
                <Route path="/participants" element={<Outlet />}>
                  <Route index element={<ParticipantsPage />} />
                  <Route element={<RepOnly forAllEvents />}>
                    <Route path="new" element={<CreateParticipantsPage />} />
                    <Route path="import" element={<ImportParticipantsPage />} />
                    <Route
                      path="edit/:participantId"
                      element={<EditParticipantsPage />}
                    />
                  </Route>
                </Route>
                <Route path="/items" element={<RepOnly />}>
                  <Route element={<Navigate to="/" replace />} index />
                  <Route path=":itemId" element={<ProgramLayout kind="item" />}>
                    <Route element={<RepOnly />}>
                      <Route
                        path="registrations"
                        element={<SingleItemRegistrationsPage />}
                      />
                      <Route
                        path="registrations/new"
                        element={<NewRegistrationPage />}
                      />
                      <Route element={<ScoresPage kind="item" />} index />
                      <Route
                        path="certificates"
                        element={<SingleItemCertificatesPage />}
                      />
                      <Route
                        path="results"
                        element={<Navigate to=".." relative="path" replace />}
                      />
                    </Route>
                    <Route element={<ManagerOnly />}>
                      <Route element={<ItemEditPage />} path="edit" />
                      <Route path="reports">
                        <Route index element={<ItemReportsPage />} />
                        <Route
                          path="registration"
                          element={<RegistrationReportPage />}
                        />
                        <Route path="results" element={<ResultReportPage />} />
                      </Route>
                    </Route>
                  </Route>
                </Route>
                <Route path="/group-items" element={<RepOnly />}>
                  <Route element={<Navigate to="/" replace />} index />
                  <Route path=":itemId" element={<ProgramLayout kind="group-item" />}>
                    <Route element={<RepOnly />}>
                      <Route element={<ScoresPage kind="group-item" />} index />
                      <Route
                        path="registrations"
                        element={<SingleGroupItemRegistrationsPage />}
                      />
                      <Route
                        path="registrations/new"
                        element={<NewGroupItemRegistrationPage />}
                      />
                      <Route
                        path="certificates"
                        element={<SingleGroupItemCertificatesPage />}
                      />
                      <Route
                        path="results"
                        element={<Navigate to=".." relative="path" replace />}
                      />
                    </Route>
                    <Route element={<ManagerOnly />}>
                      <Route element={<GroupItemEditPage />} path="edit" />
                      <Route path="reports">
                        <Route index element={<GroupItemReportsPage />} />
                        <Route
                          path="registration"
                          element={<GroupRegistrationReportPage />}
                        />
                        <Route
                          path="results"
                          element={<GroupResultReportPage />}
                        />
                      </Route>
                    </Route>
                  </Route>
                </Route>

                <Route path="/certificates" element={<CertificatesPage />} />
                <Route path="/activity" element={<ManagerOnly forAllEvents />}>
                  <Route index element={<ActivityPage />} />
                </Route>
                <Route path="/settings" element={<ControllerOnly forAllEvents />}>
                  <Route index element={<Settings />} />
                </Route>
                <Route path="/admins" element={<ControllerOnly forAllEvents />}>
                  <Route index element={<AdminsPage />} />
                </Route>
                <Route path="/events" element={<ControllerOnly />}>
                  <Route index element={<EventsPage />} />
                  <Route element={<ControllerOnly forAllEvents />}>
                    <Route path="new" element={<NewEventsPage />} />
                  </Route>
                  <Route path="edit/:eventId" element={<EditEventsPage />} />
                  <Route path="view/:eventId" element={<EventSinglePage />} />
                </Route>

                <Route path="/sections" element={<ControllerOnly forAllEvents />}>
                  <Route index element={<SectionsPage />} />
                  <Route path="new" element={<NewSectionPage />} />
                  <Route path=":sectionId/edit" element={<EditSectionPage />} />
                </Route>
                <Route path="/profile" element={<ProfilePage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AuthProvider>
        </Router>
        <Toaster />
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;

const ManagerOnly = ({ forAllEvents }: { forAllEvents?: boolean }) => {
  return (
    <ProtectedRoute requiredRole="manager" forAllEvents={forAllEvents}>
      <Outlet />
    </ProtectedRoute>
  );
};

const ControllerOnly = ({ forAllEvents }: { forAllEvents?: boolean }) => {
  return (
    <ProtectedRoute requiredRole="controller" forAllEvents={forAllEvents}>
      <Outlet />
    </ProtectedRoute>
  );
};

const RepOnly = ({ forAllEvents }: { forAllEvents?: boolean }) => {
  return (
    <ProtectedRoute requiredRole="rep" forAllEvents={forAllEvents}>
      <Outlet />
    </ProtectedRoute>
  );
};

import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { EventLayout, Layout, NotFound } from "./components/layout";
import { LanguageProvider } from "./lib/i18n";
import { CertificatesPage } from "./pages/certificates";
import { EventPage } from "./pages/event";
import { HomePage } from "./pages/home";
import { ItemsPage } from "./pages/items";
import { ProgramPage } from "./pages/items/program";
import { ParticipantsPage } from "./pages/participants";
import { ParticipantPage } from "./pages/participants/view";
import { RecordsPage } from "./pages/records";
import { SchedulePage } from "./pages/schedule";
import { ScreenPage } from "./pages/screen";
import { VerifyPage } from "./pages/verify";

const router = createBrowserRouter([
  { path: "/:eventId/screen", element: <ScreenPage /> },
  {
    element: <Layout />,
    children: [
      { path: "/", element: <HomePage /> },
      { path: "/records", element: <RecordsPage /> },
      { path: "/verify/:key", element: <VerifyPage /> },
      {
        path: "/:eventId",
        element: <EventLayout />,
        children: [
          { index: true, element: <EventPage /> },
          { path: "items", element: <ItemsPage /> },
          { path: "items/:itemId/individual", element: <ProgramPage kind="individual" /> },
          { path: "items/:itemId/group", element: <ProgramPage kind="group" /> },
          { path: "items/schedule", element: <SchedulePage /> },
          { path: "participants", element: <ParticipantsPage /> },
          { path: "participants/:participantId", element: <ParticipantPage /> },
          { path: "certificates", element: <CertificatesPage /> },
        ],
      },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

const App = () => (
  <LanguageProvider>
    <RouterProvider router={router} />
  </LanguageProvider>
);

export default App;

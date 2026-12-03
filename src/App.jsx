import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { useAuth, DataProvider } from "./context.jsx";
import { Logo } from "./ui.jsx";
import Welcome from "./pages/Welcome.jsx";
import Onboarding from "./pages/Onboarding.jsx";
import { Login, Register, Forgot, Reset, VerifyEmail } from "./pages/Auth.jsx";
import CompleteProfile from "./pages/CompleteProfile.jsx";
import Shell from "./pages/Shell.jsx";
import Discover from "./pages/Discover.jsx";
import Matches from "./pages/Matches.jsx";
import Messages from "./pages/Messages.jsx";
import Profile from "./pages/Profile.jsx";
import EditProfile from "./pages/EditProfile.jsx";
import Favorites from "./pages/Favorites.jsx";
import Boutique from "./pages/Boutique.jsx";
import Verification from "./pages/Verification.jsx";
import { Settings, Security, Help } from "./pages/Account.jsx";
import { Terms, Privacy, Credits, NotFound } from "./pages/Legal.jsx";

const Boot = () => <div className="boot"><Logo size={46} /></div>;

// Visiteurs seulement : un membre connecté va directement dans l'appli
function Guest() {
  const { user } = useAuth();
  if (user === undefined) return <Boot />;
  if (user) return <Navigate to={user.email_verified === false ? "/verification" : "/app"} replace />;
  return <Outlet />;
}

// Vérification de l'e-mail par code à 6 chiffres
function VerifyGate() {
  const { user } = useAuth();
  if (user === undefined) return <Boot />;
  if (!user) return <Navigate to="/connexion" replace />;
  if (user.email_verified !== false) return <Navigate to="/app" replace />;
  return <VerifyEmail />;
}

// Membres connectés. Tant que le profil n'est pas complété, on reste sur l'écran « Compléter son profil ».
function Member({ needsProfile }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (user === undefined) return <Boot />;
  if (!user) return <Navigate to="/connexion" replace state={{ from: loc.pathname }} />;
  if (user.email_verified === false) return <Navigate to="/verification" replace />;
  if (needsProfile && !user.profile_done) return <Navigate to="/profil/completer" replace />;
  if (!needsProfile && user.profile_done) return <Navigate to="/app" replace />;
  return needsProfile ? <DataProvider><Outlet /></DataProvider> : <Outlet />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Guest />}>
        <Route path="/" element={<Welcome />} />
        <Route path="/presentation" element={<Onboarding />} />
        <Route path="/connexion" element={<Login />} />
        <Route path="/inscription" element={<Register />} />
        <Route path="/mot-de-passe-oublie" element={<Forgot />} />
        <Route path="/reinitialiser" element={<Reset />} />
      </Route>

      <Route path="/verification" element={<VerifyGate />} />

      <Route element={<Member needsProfile={false} />}>
        <Route path="/profil/completer" element={<CompleteProfile />} />
      </Route>

      <Route path="/app" element={<Member needsProfile />}>
        <Route element={<Shell />}>
          <Route index element={<Navigate to="decouvrir" replace />} />
          <Route path="decouvrir" element={<Discover />} />
          <Route path="matchs" element={<Matches />} />
          <Route path="messages" element={<Messages />} />
          <Route path="messages/:id" element={<Messages />} />
          <Route path="profil" element={<Profile />} />
          <Route path="profil/modifier" element={<EditProfile />} />
          <Route path="favoris" element={<Favorites />} />
          <Route path="boutique" element={<Boutique />} />
          <Route path="verification" element={<Verification />} />
          <Route path="parametres" element={<Settings />} />
          <Route path="securite" element={<Security />} />
          <Route path="aide" element={<Help />} />
        </Route>
      </Route>

      <Route path="/conditions" element={<Terms />} />
      <Route path="/confidentialite" element={<Privacy />} />
      <Route path="/credits" element={<Credits />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

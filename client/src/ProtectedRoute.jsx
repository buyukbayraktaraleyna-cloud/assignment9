import { Navigate, useLocation } from "react-router";
import { useAuth } from "./AuthContext.jsx";

// Shows its children only when a session exists. A visitor without a
// session is sent to the login page, which remembers the page they asked for.
function ProtectedRoute({ children }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children;
}

export default ProtectedRoute;
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { AuthProvider } from "./AuthContext.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {/* Every component below can read the session with useAuth() */}
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>
);
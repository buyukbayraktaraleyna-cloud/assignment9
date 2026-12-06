import { Navigate, Route, Routes } from "react-router";
import BooksPage from "./pages/BooksPage.jsx";

// Page routing; the login page and protected routes are added next
function App() {
  return (
    <Routes>
      <Route path="/" element={<BooksPage />} />
      {/* Any unknown address goes back to the books page */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
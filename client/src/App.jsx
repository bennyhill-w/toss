import Laptop from "./pages/Laptop";
import Phone from "./pages/Phone";

export default function App() {
  return window.location.pathname === "/join" ? <Phone /> : <Laptop />;
}

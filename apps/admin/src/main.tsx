import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { NotificationProvider } from "./components/notifications/NotificationProvider";
import App from "./app/App";
import "./styles/theme.css";

ReactDOM.createRoot(
  document.getElementById("root")!
).render(
  <React.StrictMode>
    <BrowserRouter>
      <NotificationProvider><App /></NotificationProvider>
    </BrowserRouter>
  </React.StrictMode>
);
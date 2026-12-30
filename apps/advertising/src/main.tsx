import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AppErrorBoundary } from "@amal/ui";
import "./style.css";
import "./styles/01.css";
import "./styles/02.css";
import "./styles/03.css";
createRoot(document.getElementById("root")!).render(<React.StrictMode><AppErrorBoundary><App /></AppErrorBoundary></React.StrictMode>);

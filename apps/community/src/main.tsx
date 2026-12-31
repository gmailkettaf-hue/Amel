import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "@amal/ui/workspace.css";
import "./style.css";
import "./community-interactions.css";
import { AppErrorBoundary } from "@amal/ui";
ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode><AppErrorBoundary><App/></AppErrorBoundary></React.StrictMode>);

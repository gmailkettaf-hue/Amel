import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./style.css";
import { AppErrorBoundary } from "@amal/ui";
ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode><AppErrorBoundary><App/></AppErrorBoundary></React.StrictMode>);
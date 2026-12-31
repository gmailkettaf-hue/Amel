import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import ArtisanProfilePage from "./ArtisanProfilePage";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AppErrorBoundary } from "@amal/ui";
import "@amal/ui/workspace.css";
import "@amal/ui/amal-design-tokens.css";
import "./style.css";
import "./styles/01.css";
import "./styles/02.css";
import "./styles/03.css";
import "./styles/04.css";

const queryClient = new QueryClient();
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppErrorBoundary>
          <Routes>
            <Route path="/" element={<App />} />
            <Route path="/artisans/:artisanId" element={<ArtisanProfilePage />} />
          </Routes>
        </AppErrorBoundary>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);


import React from "react";
import ReactDOM from "react-dom/client";
import { AppErrorBoundary } from "@amal/ui";
import App from "../../core/src/App";
import "@amal/ui/workspace.css";
import "../../core/src/style.css";
import "../../core/src/styles/01.css";
import "../../core/src/styles/02.css";
import "../../core/src/styles/03.css";
import "@amal/ui/amal-design-tokens.css";

const rootElement = document.getElementById("root");
if (!rootElement) {
  document.body.innerHTML = '<main dir="rtl" style="padding:32px;font-family:Tahoma,sans-serif;color:#30203D"><h1>تعذر تحميل أمال</h1><p>عنصر الصفحة الرئيسي غير موجود.</p></main>';
} else {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </React.StrictMode>,
  );
}

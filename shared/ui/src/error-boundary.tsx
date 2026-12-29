import React from "react";

export class AppErrorBoundary extends React.Component<React.PropsWithChildren, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error("AMAL app render failed:", error);
  }

  render() {
    if (this.state.hasError) {
      return React.createElement(
        "main",
        {
          dir: "rtl",
          role: "alert",
          style: {
            minHeight: "100vh",
            display: "grid",
            placeItems: "center",
            padding: 24,
            background: "#f3f8ff",
            color: "#203247",
            fontFamily: "Tahoma, sans-serif",
            textAlign: "center",
          },
        },
        React.createElement(
          "section",
          null,
          React.createElement("h1", null, "تعذر تحميل التطبيق"),
          React.createElement("p", null, "حدث خطأ غير متوقع أثناء عرض التطبيق. أعد تحميل الصفحة للمحاولة مجدداً."),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: () => window.location.reload(),
              style: {
                padding: "12px 22px",
                border: 0,
                borderRadius: 12,
                background: "#315b82",
                color: "white",
                font: "inherit",
              },
            },
            "إعادة المحاولة",
          ),
        ),
      );
    }
    return this.props.children;
  }
}

import React, { Component, type ErrorInfo, type ReactNode } from "react";
import { invokeApi } from "../lib/api";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public override state: State = {
    hasError: false,
    error: null,
    errorInfo: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({ errorInfo });
    // Log to backend logger
    const token = localStorage.getItem("token") || undefined;
    invokeApi("maintenance.logRendererError", token, {
      errorCode: "RENDERER_UNHANDLED_EXCEPTION",
      errorMessage: error.message || "Unknown renderer error",
      stackTrace: error.stack + "\n\nComponent Stack:\n" + errorInfo.componentStack,
      page: window.location.hash || "React App Root"
    }).catch((err) => {
      console.error("Failed to send error log to backend:", err);
    });
  }

  private handleReload = () => {
    window.location.reload();
  };

  public override render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-900" dir="rtl">
          <div className="w-full max-w-2xl rounded-2xl border border-red-100 bg-white p-8 shadow-xl dark:border-red-950 dark:bg-slate-950">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-500">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                  className="h-10 w-10"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                  />
                </svg>
              </div>

              <h1 className="mt-6 text-2xl font-black text-slate-950 dark:text-white">
                عذراً، حدث خطأ غير متوقع في النظام!
              </h1>
              
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                تم تسجيل تفاصيل الخطأ تلقائياً في سجلات صيانة النظام. يرجى إعادة محاولة تحميل الصفحة أو التواصل مع الدعم الفني.
              </p>

              <div className="mt-6 w-full rounded-xl bg-slate-50 p-4 text-right dark:bg-slate-900/50">
                <div className="text-xs font-bold text-red-600 dark:text-red-400 mb-1">
                  تفاصيل الخطأ:
                </div>
                <div className="font-mono text-xs text-slate-700 dark:text-slate-300 break-words overflow-auto max-h-40">
                  {this.state.error?.toString()}
                </div>
                {this.state.errorInfo && (
                  <div className="mt-3 font-mono text-[10px] text-slate-400 dark:text-slate-500 overflow-auto max-h-40 whitespace-pre-wrap">
                    {this.state.errorInfo.componentStack}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={this.handleReload}
                className="mt-8 flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white shadow-lg shadow-primary/20 transition-all hover:bg-primary/95"
              >
                إعادة تحميل البرنامج
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

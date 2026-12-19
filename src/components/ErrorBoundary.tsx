import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#FCFBF8] border border-[#DFDBD2] rounded-xl p-8">
            <h1 className="font-editorial text-3xl text-[#102C20] mb-3">Unable to load view</h1>
            <p className="text-sm text-[#3E4540] leading-relaxed mb-6">
              Something interrupted this page. You can reload to restore your session safely.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#163C2C] transition-colors"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

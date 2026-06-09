import React from "react";

export class ErrorBoundary extends React.Component<React.PropsWithChildren, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return <div className="grid min-h-screen place-items-center bg-[#0b0e13] text-ink">The editor hit an error.</div>;
    }
    return this.props.children;
  }
}

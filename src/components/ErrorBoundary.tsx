import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected module rendering error.'
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Module ErrorBoundary caught:', error, info);
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="card" style={{ textAlign: 'center', padding: '2rem' }}>
          <AlertTriangle
            size={28}
            style={{ color: '#ef4444', marginBottom: '0.5rem' }}
          />
          <h3 className="card-title">Diagnostic Module Failed to Load</h3>
          <p className="card-desc" style={{ margin: '0.5rem 0 1rem' }}>
            {this.state.message}
          </p>
          <button className="btn btn-primary" onClick={this.handleRetry}>
            <RotateCcw size={15} />
            <span>Retry Module</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

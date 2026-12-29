'use client';

/**
 * Page Error Boundary
 * Error Handling: Catches React errors and displays fallback UI
 * User Experience: Prevents app crashes with graceful error handling
 * i18n: Accepts translations as props with fallback defaults
 */

import React, { Component, ReactNode } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { Button } from '@diboas/ui';
import { monitoringService } from '@/lib/monitoring';
import { Logger } from '@/lib/monitoring/Logger';

/**
 * Translation strings for the error boundary
 * Defaults provided for resilience when i18n is unavailable
 */
interface ErrorBoundaryTranslations {
  title: string;
  message: string;
  tryAgain: string;
  refreshPage: string;
  devDetails: string;
}

const DEFAULT_TRANSLATIONS: ErrorBoundaryTranslations = {
  title: 'Something went wrong',
  message:
    'We encountered an unexpected error. Please try refreshing the page or contact support if the problem persists.',
  tryAgain: 'Try Again',
  refreshPage: 'Refresh Page',
  devDetails: 'Error Details (Development)',
};

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: React.ErrorInfo) => void;
  translations?: Partial<ErrorBoundaryTranslations>;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class PageErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    // `notFound()` and `redirect()` travel as errors. They belong to Next.js: caught here, an unknown address said
    // "Something went wrong" and was reported as a crash.
    unstable_rethrow(error);
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    Logger.error('PageErrorBoundary caught an error', {
      error: error.message,
      componentStack: errorInfo.componentStack,
    });

    // Track error with monitoring service
    monitoringService.trackError(error, {
      componentStack: errorInfo.componentStack,
      errorBoundary: 'PageErrorBoundary',
      errorType: 'react_error',
    });

    // Call custom error handler if provided
    this.props.onError?.(error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: undefined });
  };

  public render() {
    if (this.state.hasError) {
      // Use custom fallback if provided
      if (this.props.fallback) {
        return this.props.fallback;
      }

      // Merge translations with defaults
      const t = { ...DEFAULT_TRANSLATIONS, ...this.props.translations };

      // Default error UI
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
          <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-6 text-center">
            <div className="mb-4">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg
                  className="w-8 h-8 text-red-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"
                  />
                </svg>
              </div>
              <h2 className="text-xl font-semibold text-gray-900 mb-2">{t.title}</h2>
              <p className="text-gray-600 mb-6">{t.message}</p>
            </div>

            <div className="space-y-3">
              <Button onClick={this.handleReset} variant="gradient" size="sm" className="w-full">
                {t.tryAgain}
              </Button>

              <Button
                onClick={() => window.location.reload()}
                variant="outline"
                size="sm"
                className="w-full"
              >
                {t.refreshPage}
              </Button>
            </div>

            {process.env.NODE_ENV === 'development' && this.state.error && (
              <details className="mt-4 text-left">
                <summary className="cursor-pointer text-sm text-gray-500 hover:text-gray-700">
                  {t.devDetails}
                </summary>
                <pre className="mt-2 text-xs bg-gray-100 p-2 rounded overflow-auto">
                  {this.state.error.stack}
                </pre>
              </details>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

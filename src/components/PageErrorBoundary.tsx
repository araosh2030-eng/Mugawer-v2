import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import type { Lang } from '../data/translations';

interface PageErrorBoundaryProps {
  lang: Lang;
  children: React.ReactNode;
  resetKey?: string;
}

interface PageErrorBoundaryState {
  hasError: boolean;
}

/**
 * Page-level React Error Boundary.
 * Shows a friendly Arabic/English fallback with a "Try again" button
 * and NEVER exposes raw technical error messages or stack traces to users.
 */
export class PageErrorBoundary extends React.Component<
  PageErrorBoundaryProps,
  PageErrorBoundaryState
> {
  constructor(props: PageErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): PageErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: React.ErrorInfo): void {
    // Intentionally swallow raw technical details from UI; never display stacks to users.
  }

  componentDidUpdate(prevProps: PageErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      const isAr = this.props.lang !== 'en';
      return (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          role="alert"
          className="w-full min-h-[55vh] flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full rounded-[16px] bg-white dark:bg-[#0D4D3F] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 shadow-xl p-6 sm:p-8 text-center space-y-4 text-[#12352C] dark:text-[#F3EAD8]">
            <div className="w-12 h-12 rounded-[14px] bg-[#FFD60A]/25 text-[#0F5B4A] dark:text-[#FFD60A] mx-auto inline-flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-extrabold">
              {isAr ? 'حدث خلل غير متوقع في عرض هذه الصفحة' : 'Something went wrong loading this page'}
            </h2>
            <p className="text-sm opacity-80 leading-relaxed">
              {isAr
                ? 'نعتذر عن هذا الخطأ المؤقت. يمكنك المحاولة مرة أخرى الآن دون فقدان بياناتك.'
                : 'Sorry for the interruption. You can try again now without losing your saved data.'}
            </p>
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-[12px] bg-[#0F5B4A] hover:bg-[#0A4237] dark:bg-[#FFD60A] dark:hover:bg-[#F0C400] text-[#F3EAD8] dark:text-[#12352C] text-sm font-extrabold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{isAr ? 'حاول مرة أخرى' : 'Try again'}</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

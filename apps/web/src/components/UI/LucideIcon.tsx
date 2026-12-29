import React from 'react';
import { cn } from '@diboas/ui';
import {
  Menu,
  X,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Sparkles,
  Check,
  Link2,
  CheckCircle,
  CheckCircle2,
  AlertTriangle,
  Play,
  Pause,
  Users,
  Globe,
  Award,
  Lock,
  TrendingUp,
  Send,
  LineChart,
  Target,
  XCircle,
  Gift,
  ShieldCheck,
  Plane,
  Zap,
  BarChart3,
  Palmtree,
  Clock,
  AlertCircle,
  History,
  RefreshCw,
  Share2,
  Info,
  Briefcase,
  Plus,
  CreditCard,
  PiggyBank,
  Wallet,
  Search,
  BookOpen,
  Link,
  Download,
  Calculator,
  MessageCircle,
  Tag,
  ArrowLeftRight,
  FileText,
  Landmark,
  type LucideIcon as LucideIconType,
} from 'lucide-react';

/**
 * Centralized Lucide icon re-exports.
 * All components should import icons from this file — never directly from 'lucide-react'.
 * Default strokeWidth for all Lucide icons is 2 (the library default).
 */
export {
  Menu,
  X,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Link2,
  CheckCircle,
  CheckCircle2,
  AlertTriangle,
  Play,
  Pause,
  Users,
  Globe,
  Award,
  Lock,
  TrendingUp,
  Send,
  LineChart,
  Target,
  XCircle,
  Gift,
  ShieldCheck,
  Plane,
  Zap,
  BarChart3,
  Palmtree,
  Clock,
  AlertCircle,
  History,
  RefreshCw,
  Share2,
  Info,
  Briefcase,
  Plus,
  CreditCard,
  PiggyBank,
  Wallet,
  // btc-history page (plan P18, D-A9): the archive search, its empty state and the copy-link button.
  Search,
  BookOpen,
  Link,
  // The workbook's download buttons (docs #427)
  Download,
  // The areas of the Learn start page (docs #412)
  Calculator,
  MessageCircle,
  // The four jobs of a currency (docs #419)
  Tag,
  ArrowLeftRight,
  FileText,
  Landmark,
};

export type { LucideIconType };

interface LucideIconProps {
  icon: LucideIconType | null | undefined;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizeClasses = {
  xs: 'w-3 h-3',
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
  lg: 'w-6 h-6',
  xl: 'w-8 h-8',
};

/**
 * LucideIcon Component
 *
 * DRY Principle: Standardizes Lucide icon usage
 * - Consistent sizing system
 * - Centralized icon imports
 * - Proper accessibility
 */
export function LucideIcon({
  icon: Icon,
  size = 'md',
  className,
  ...props
}: LucideIconProps & React.ComponentProps<'svg'>) {
  if (!Icon) {
    return (
      <span
        className={cn(sizeClasses[size], 'inline-block bg-current opacity-20 rounded', className)}
        aria-hidden="true"
        title="Icon unavailable"
      />
    );
  }
  return <Icon className={cn(sizeClasses[size], className)} aria-hidden="true" {...props} />;
}

/**
 * Pre-configured Navigation Icons
 */
export function MenuIcon({ size = 'lg', className, ...props }: Omit<LucideIconProps, 'icon'>) {
  return <LucideIcon icon={Menu} size={size} className={className} {...props} />;
}

export function CloseIcon({ size = 'lg', className, ...props }: Omit<LucideIconProps, 'icon'>) {
  return <LucideIcon icon={X} size={size} className={className} {...props} />;
}

export function ChevronRightIcon({
  size = 'lg',
  className,
  ...props
}: Omit<LucideIconProps, 'icon'>) {
  return <LucideIcon icon={ChevronRight} size={size} className={className} {...props} />;
}

export function ChevronLeftIcon({
  size = 'lg',
  className,
  ...props
}: Omit<LucideIconProps, 'icon'>) {
  return <LucideIcon icon={ChevronLeft} size={size} className={className} {...props} />;
}

export function SparklesIcon({ size = 'sm', className, ...props }: Omit<LucideIconProps, 'icon'>) {
  return <LucideIcon icon={Sparkles} size={size} className={className} {...props} />;
}

/**
 * Navigation Icon Toggle
 *
 * DRY Principle: Consolidates menu/close toggle pattern
 */
export function NavigationToggle({
  isOpen,
  size = 'lg',
  className,
  ...props
}: {
  isOpen: boolean;
} & Omit<LucideIconProps, 'icon'> &
  React.ComponentProps<'svg'>) {
  return isOpen ? (
    <CloseIcon size={size} className={className} {...props} />
  ) : (
    <MenuIcon size={size} className={className} {...props} />
  );
}

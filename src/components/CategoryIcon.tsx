import {
  Briefcase,
  Car,
  CreditCard,
  GraduationCap,
  HeartPulse,
  Home,
  Phone,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Tag,
  Utensils,
  Wallet,
  Zap,
} from 'lucide-react'
import type { CategoryIconName } from '../types/finance'

interface CategoryIconProps {
  name: CategoryIconName
  className?: string
}

export function CategoryIcon({ name, className = 'h-4 w-4' }: CategoryIconProps) {
  switch (name) {
    case 'wallet':
      return <Wallet className={className} />
    case 'briefcase':
      return <Briefcase className={className} />
    case 'sparkles':
      return <Sparkles className={className} />
    case 'home':
      return <Home className={className} />
    case 'shopping-cart':
      return <ShoppingCart className={className} />
    case 'car':
      return <Car className={className} />
    case 'heart-pulse':
      return <HeartPulse className={className} />
    case 'graduation-cap':
      return <GraduationCap className={className} />
    case 'utensils':
      return <Utensils className={className} />
    case 'shopping-bag':
      return <ShoppingBag className={className} />
    case 'credit-card':
      return <CreditCard className={className} />
    case 'phone':
      return <Phone className={className} />
    case 'zap':
      return <Zap className={className} />
    case 'tag':
    default:
      return <Tag className={className} />
  }
}

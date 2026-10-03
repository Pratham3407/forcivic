import type { LucideIcon } from "lucide-react-native";
// Deep per-icon imports: see ./lucide for why the package root is avoided.
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BadgeCheck,
  Ban,
  Bath,
  Bell,
  Bug,
  Building,
  Building2,
  Calendar,
  Camera,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CirclePlay,
  CirclePlus,
  ClipboardList,
  Clock,
  Construction,
  Droplets,
  EllipsisVertical,
  Eye,
  EyeOff,
  FileWarning,
  Film,
  Flag,
  Hammer,
  Hourglass,
  House,
  ImagePlus,
  Images,
  Info,
  Landmark,
  Languages,
  Leaf,
  Lightbulb,
  LoaderCircle,
  Locate,
  Lock,
  LogOut,
  Mail,
  Map,
  MapPin,
  MapPinOff,
  MapPinned,
  Maximize2,
  Megaphone,
  MessageCircle,
  Milestone,
  Minus,
  MoreHorizontal,
  Navigation,
  NavigationOff,
  Newspaper,
  PenLine,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Route,
  Ruler,
  Satellite,
  Search,
  SearchX,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SquarePen,
  ThumbsUp,
  TrafficCone,
  Trash2,
  Trees,
  TriangleAlert,
  Trophy,
  Upload,
  User,
  UserPlus,
  Users,
  Video,
  Wand2,
  Waves,
  Wind,
  Wrench,
  X,
  Zap
} from "./lucide";

/**
 * Legacy `name` string -> Lucide component.
 *
 * The keys are the Material-style names that predate the redesign. They are
 * kept verbatim so the 139 existing `<Icon name="..." />` call sites across 14
 * files keep working while screens migrate to semantic Lucide names. New code
 * should import the Lucide component directly instead of going through here.
 *
 * Coverage is exhaustive: every key reachable from `src/` is present, including
 * the three the old map was missing (`error_outline`, `pin_drop`, `replay`) and
 * the `CATEGORIES[].icon` values that come from the generated shared taxonomy.
 * `user.badges[].icon` is server-supplied and unbounded, so it flows through
 * `getIcon()`'s fallback rather than being keyed here.
 */
const ICON_MAP = {
  // Navigation
  home: House,
  map: Map,
  add_circle: CirclePlus,
  assignment: ClipboardList,
  person: User,
  arrow_back: ArrowLeft,
  arrow_forward: ArrowRight,

  // Actions
  notifications: Bell,
  location_on: MapPin,
  pin_drop: MapPinned,
  near_me: Navigation,
  directions: Route,
  search: Search,
  search_off: SearchX,
  filter_list: SlidersHorizontal,
  send: Send,
  fullscreen: Maximize2,
  my_location: Locate,
  gps_fixed: Satellite,
  gps_off: NavigationOff,
  location_off: MapPinOff,
  add: Plus,
  remove: Minus,
  more_vert: EllipsisVertical,

  // Issue types
  warning: TriangleAlert,
  construction: Construction,
  water_drop: Droplets,
  plumbing: Wrench,
  delete: Trash2,
  eco: Leaf,
  park: Trees,

  // Status
  check: Check,
  check_circle: CircleCheck,
  error_outline: CircleAlert,
  replay: RotateCcw,
  verified: BadgeCheck,
  verified_user: ShieldCheck,
  sync: RefreshCw,
  pending: Hourglass,

  // Content
  thumb_up: ThumbsUp,
  chat_bubble: MessageCircle,
  photo_camera: Camera,
  shutter_camera: Camera,
  calendar_today: Calendar,
  distance: Ruler,
  campaign: Megaphone,
  domain: Building,
  group: Users,
  group_add: UserPlus,
  add_road: Milestone,
  military_tech: Award,
  flag: Flag,

  // UI
  lock: Lock,
  mail: Mail,
  visibility: Eye,
  visibility_off: EyeOff,
  info: Info,
  report: FileWarning,
  process_chart: ChartColumn,
  leaderboard: Trophy,
  dynamic_feed: Newspaper,
  account_balance: Landmark,

  // Auth / settings
  translate: Languages,
  language: Languages,
  logout: LogOut,
  edit: SquarePen,
  settings: Settings,
  chevron_right: ChevronRight,
  arrow_drop_down: ChevronDown,
  keyboard_arrow_down: ChevronDown,
  schedule: Clock,
  add_photo_alternate: ImagePlus,
  photo_library: Images,
  video_library: Film,
  play_circle: CirclePlay,
  play_arrow: Play,
  videocam: Video,
  upload: Upload,
  not_interested: Ban,
  close: X,

  // Report flow (5-step design)
  lightbulb: Lightbulb,
  health_and_safety: ShieldAlert,
  more_horiz: MoreHorizontal,
  auto_awesome: Sparkles,
  magic_button: Wand2,
  maps_ar: Map,
  progress_activity: LoaderCircle,
  documentation: PenLine,

  // CATEGORIES[].icon - verbatim values from the generated shared taxonomy.
  // The three divergences below are intentional and recorded in docs/agents.md.
  Construction,
  Trash2,
  Droplets,
  Waves,
  Zap,
  AlertTriangle: TriangleAlert,
  Car: TrafficCone,
  HeartPulse: Bug,
  Trees,
  CloudRain: Wind,
  Building2,
  Bath,
  ShieldAlert,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICON_MAP;

export const ICON_REGISTRY: Readonly<Record<IconName, LucideIcon>> = ICON_MAP;

export const FALLBACK_ICON: LucideIcon = Info;

/**
 * Resolve a legacy icon name to a Lucide component. Unknown or missing names
 * fall back to a neutral shield instead of rendering nothing, because
 * `user.badges[].icon` originates from the server.
 */
export function getIcon(name?: string | null): LucideIcon {
  if (!name) return FALLBACK_ICON;
  return ICON_REGISTRY[name as IconName] ?? FALLBACK_ICON;
}

export function hasIcon(name?: string | null): boolean {
  return !!name && name in ICON_REGISTRY;
}
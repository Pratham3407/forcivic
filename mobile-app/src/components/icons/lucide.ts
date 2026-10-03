/**
 * Allow-list of the Lucide icons this app actually renders.
 *
 * Importing from "lucide-react-native" pulls its whole barrel, and Metro does
 * not tree-shake it away -- an Android export shipped all ~1850 icon modules.
 * The package publishes a "./icons/*" subpath, so this module re-exports the
 * used icons one file at a time and keeps the bundle at ~86 modules.
 *
 * Names are the familiar Lucide export names (Building2, Trash2, Wand2,
 * Waves, FileWarning, MoreHorizontal) even where the underlying module file is
 * the canonical lucide name (building-complex, trash, wand-sparkles,
 * waves-horizontal, file-exclamation-point, ellipsis). Those are documented
 * aliases of the same components.
 *
 * Note the version drift: lucide-react-native 1.50 dropped the legacy `filter`
 * name in favour of `funnel`, and this allow-list follows the installed
 * version rather than older docs. __tests__/iconExports.test.js fails if a
 * consumer imports a name that is not exported here -- an unexported name is
 * silently `undefined`, and NativeWind's JSX runtime then dies with an opaque
 * "Cannot read properties of undefined (reading 'displayName')" while
 * *creating* the element, far from the real cause.
 *
 * Add a new icon here first, then reference it by name -- do not import from
 * the package root in application code.
 */

export { default as ArrowLeft } from "lucide-react-native/icons/arrow-left";
export { default as ArrowRight } from "lucide-react-native/icons/arrow-right";
export { default as Award } from "lucide-react-native/icons/award";
export { default as BadgeCheck } from "lucide-react-native/icons/badge-check";
export { default as Ban } from "lucide-react-native/icons/ban";
export { default as Bath } from "lucide-react-native/icons/bath";
export { default as Bell } from "lucide-react-native/icons/bell";
export { default as BellOff } from "lucide-react-native/icons/bell-off";
export { default as Bug } from "lucide-react-native/icons/bug";
export { default as Building } from "lucide-react-native/icons/building";
export { default as Building2 } from "lucide-react-native/icons/building-complex";
export { default as Calendar } from "lucide-react-native/icons/calendar";
export { default as Camera } from "lucide-react-native/icons/camera";
export { default as ChartColumn } from "lucide-react-native/icons/chart-column";
export { default as Check } from "lucide-react-native/icons/check";
export { default as ChevronDown } from "lucide-react-native/icons/chevron-down";
export { default as ChevronRight } from "lucide-react-native/icons/chevron-right";
export { default as CircleAlert } from "lucide-react-native/icons/circle-alert";
export { default as CircleCheck } from "lucide-react-native/icons/circle-check";
export { default as CirclePlay } from "lucide-react-native/icons/circle-play";
export { default as CirclePlus } from "lucide-react-native/icons/circle-plus";
export { default as ClipboardList } from "lucide-react-native/icons/clipboard-list";
export { default as Clock } from "lucide-react-native/icons/clock";
export { default as Construction } from "lucide-react-native/icons/construction";
export { default as Droplets } from "lucide-react-native/icons/droplets";
export { default as EllipsisVertical } from "lucide-react-native/icons/ellipsis-vertical";
export { default as Eye } from "lucide-react-native/icons/eye";
export { default as EyeOff } from "lucide-react-native/icons/eye-off";
export { default as FileWarning } from "lucide-react-native/icons/file-exclamation-point";
export { default as Film } from "lucide-react-native/icons/film";
export { default as Flag } from "lucide-react-native/icons/flag";
export { default as Funnel } from "lucide-react-native/icons/funnel";
export { default as Hammer } from "lucide-react-native/icons/hammer";
export { default as Hourglass } from "lucide-react-native/icons/hourglass";
export { default as House } from "lucide-react-native/icons/house";
export { default as ImagePlus } from "lucide-react-native/icons/image-plus";
export { default as Images } from "lucide-react-native/icons/images";
export { default as Info } from "lucide-react-native/icons/info";
export { default as Landmark } from "lucide-react-native/icons/landmark";
export { default as Languages } from "lucide-react-native/icons/languages";
export { default as Leaf } from "lucide-react-native/icons/leaf";
export { default as Lightbulb } from "lucide-react-native/icons/lightbulb";
export { default as LoaderCircle } from "lucide-react-native/icons/loader-circle";
export { default as Locate } from "lucide-react-native/icons/locate";
export { default as Lock } from "lucide-react-native/icons/lock";
export { default as LogOut } from "lucide-react-native/icons/log-out";
export { default as Mail } from "lucide-react-native/icons/mail";
export { default as Map } from "lucide-react-native/icons/map";
export { default as MapPin } from "lucide-react-native/icons/map-pin";
export { default as MapPinOff } from "lucide-react-native/icons/map-pin-off";
export { default as MapPinned } from "lucide-react-native/icons/map-pinned";
export { default as Maximize2 } from "lucide-react-native/icons/maximize-2";
export { default as Megaphone } from "lucide-react-native/icons/megaphone";
export { default as MessageCircle } from "lucide-react-native/icons/message-circle";
export { default as Milestone } from "lucide-react-native/icons/milestone";
export { default as Minus } from "lucide-react-native/icons/minus";
export { default as MoreHorizontal } from "lucide-react-native/icons/ellipsis";
export { default as Navigation } from "lucide-react-native/icons/navigation";
export { default as NavigationOff } from "lucide-react-native/icons/navigation-off";
export { default as Newspaper } from "lucide-react-native/icons/newspaper";
export { default as PenLine } from "lucide-react-native/icons/pen-line";
export { default as Play } from "lucide-react-native/icons/play";
export { default as Plus } from "lucide-react-native/icons/plus";
export { default as RefreshCw } from "lucide-react-native/icons/refresh-cw";
export { default as RotateCcw } from "lucide-react-native/icons/rotate-ccw";
export { default as Route } from "lucide-react-native/icons/route";
export { default as Ruler } from "lucide-react-native/icons/ruler";
export { default as Satellite } from "lucide-react-native/icons/satellite";
export { default as Search } from "lucide-react-native/icons/search";
export { default as SearchX } from "lucide-react-native/icons/search-x";
export { default as Send } from "lucide-react-native/icons/send";
export { default as Settings } from "lucide-react-native/icons/settings";
export { default as ShieldAlert } from "lucide-react-native/icons/shield-alert";
export { default as ShieldCheck } from "lucide-react-native/icons/shield-check";
export { default as SlidersHorizontal } from "lucide-react-native/icons/sliders-horizontal";
export { default as Sparkles } from "lucide-react-native/icons/sparkles";
export { default as SquarePen } from "lucide-react-native/icons/square-pen";
export { default as ThumbsUp } from "lucide-react-native/icons/thumbs-up";
export { default as TrafficCone } from "lucide-react-native/icons/traffic-cone";
export { default as Trash2 } from "lucide-react-native/icons/trash";
export { default as Trees } from "lucide-react-native/icons/trees";
export { default as TriangleAlert } from "lucide-react-native/icons/triangle-alert";
export { default as Trophy } from "lucide-react-native/icons/trophy";
export { default as Upload } from "lucide-react-native/icons/upload";
export { default as User } from "lucide-react-native/icons/user";
export { default as UserPlus } from "lucide-react-native/icons/user-plus";
export { default as Users } from "lucide-react-native/icons/users";
export { default as Video } from "lucide-react-native/icons/video";
export { default as Wand2 } from "lucide-react-native/icons/wand-sparkles";
export { default as Waves } from "lucide-react-native/icons/waves-horizontal";
export { default as Wind } from "lucide-react-native/icons/wind";
export { default as Wrench } from "lucide-react-native/icons/wrench";
export { default as X } from "lucide-react-native/icons/x";
export { default as Zap } from "lucide-react-native/icons/zap";
export { default as CheckCheck } from "lucide-react-native/icons/check-check";
export { default as Moon } from "lucide-react-native/icons/moon";
export { default as Pencil } from "lucide-react-native/icons/pencil";
export { default as Smartphone } from "lucide-react-native/icons/smartphone";
export { default as Sun } from "lucide-react-native/icons/sun";

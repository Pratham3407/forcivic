import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  StyleSheet,
  TextInput,
  ActivityIndicator,
} from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { COLORS, FONTS, RADIUS, SHADOWS } from "../theme/colors";
import Icon from "../components/Icon";
import StatusBadge from "../components/StatusBadge";
import CommentItem from "../components/CommentItem";
import FlagModal from "../components/FlagModal";
import { STATUS_LIFECYCLE } from "../shared/constants";
import { api, resolveMediaUrl } from "../services/api";
import { formatDuration } from "../utils/mediaFormat";
import { useI18n } from "../i18n/LanguageContext";

const MAX_COMMENT_LENGTH = 500;

const STATUS_KEY = {
  Reported: "detail.statusReported",
  Acknowledged: "detail.statusAcknowledged",
  Assigned: "detail.statusAssigned",
  "In Progress": "detail.statusInProgress",
  Resolved: "detail.statusResolved",
  "Verified/Closed": "detail.statusVerified",
  Flagged: "detail.statusFlagged",
};

// Evidence video: shows the Cloudinary first-frame poster (thumbnailUrl) with a
// play badge + duration, and swaps to a real player (expo-video) on tap.
// Handles: missing URL, thumbnail load failure, player loading state, and
// playback errors (falls back to the poster + localized error message).
function VideoEvidence({ item }) {
  const { t } = useI18n();
  const [playing, setPlaying] = useState(false);
  const [playerStatus, setPlayerStatus] = useState("idle");
  const [thumbFailed, setThumbFailed] = useState(false);
  const hasUrl = !!item.url;
  const duration = formatDuration(item.duration);
  const player = useVideoPlayer(hasUrl ? item.url : null, (p) => {
    p.loop = false;
  });

  useEffect(() => {
    const sub = player.addListener("statusChange", ({ status }) =>
      setPlayerStatus(status),
    );
    return () => sub.remove();
  }, [player]);

  const stopPlayback = () => {
    setPlaying(false);
    player.pause();
  };

  if (!hasUrl) {
    return (
      <View style={[styles.fieldPhoto, SHADOWS.card, styles.videoPlaceholder]}>
        <Icon name="videocam" size={28} color={COLORS.onSurfaceVariant} />
        <Text style={styles.videoErrorText}>{t("detail.videoError")}</Text>
      </View>
    );
  }

  if (playing) {
    if (playerStatus === "error") {
      return (
        <View style={[styles.fieldPhoto, SHADOWS.card, styles.videoPlaceholder]}>
          <Icon name="error_outline" size={28} color={COLORS.onSurfaceVariant} />
          <Text style={styles.videoErrorText}>{t("detail.videoError")}</Text>
          <TouchableOpacity
            onPress={stopPlayback}
            activeOpacity={0.7}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Text style={styles.videoBackText}>{t("detail.videoBackToPoster")}</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (playerStatus === "loading" || playerStatus === "idle") {
      return (
        <View style={[styles.fieldPhoto, SHADOWS.card, styles.videoPlaceholder]}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      );
    }
    return (
      <View style={[styles.fieldPhoto, SHADOWS.card]}>
        <VideoView
          player={player}
          style={styles.fieldPhotoImg}
          nativeControls
          contentFit="contain"
        />
      </View>
    );
  }

  return (
    <TouchableOpacity
      style={[styles.fieldPhoto, SHADOWS.card]}
      activeOpacity={0.85}
      onPress={() => {
        setPlaying(true);
        player.play();
      }}
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
    >
      {item.thumbnailUrl && !thumbFailed ? (
        <Image
          source={{ uri: item.thumbnailUrl }}
          style={styles.fieldPhotoImg}
          resizeMode="cover"
          onError={() => setThumbFailed(true)}
        />
      ) : (
        <View style={[styles.fieldPhotoImg, styles.videoPlaceholder]}>
          <Icon name="videocam" size={28} color={COLORS.onSurfaceVariant} />
        </View>
      )}
      {duration ? (
        <View style={styles.videoDurationBadge}>
          <Icon name="videocam" size={11} color={COLORS.onPrimary} />
          <Text style={styles.videoDurationText}>{duration}</Text>
        </View>
      ) : null}
      <View style={styles.videoPlayBadge}>
        <Icon name="play_arrow" size={22} color={COLORS.onPrimary} />
      </View>
    </TouchableOpacity>
  );
}

export default function IssueDetailScreen({
  issue,
  userName = "Citizen",
  userId,
  onBack,
  onUpvote,
  onUpdateStatus,
  onAddComment,
  onFlagIssue,
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentText, setCommentText] = useState("");
  const [sendingComment, setSendingComment] = useState(false);
  const [flagVisible, setFlagVisible] = useState(false);
  const [flagSubmitting, setFlagSubmitting] = useState(false);

  const targetId = issue?.ticketId || issue?._id || issue?.id || "";

  // Load comments whenever the detail opens on a different issue.
  useEffect(() => {
    let cancelled = false;
    setCommentsLoading(true);
    api
      .getComments(targetId)
      .then((list) => {
        if (cancelled) return;
        setComments(Array.isArray(list) ? list : []);
        setCommentsLoading(false);
      })
      .catch(() => {
        if (!cancelled) setCommentsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [targetId]);

  if (!issue) return null;

  const currentIdx = STATUS_LIFECYCLE.indexOf(issue.status);
  const canVerify = issue.status === "Resolved";
  const upvoted = !!issue.hasUpvoted;

  const handleVerify = () => {
    if (!targetId || busy) return;
    setBusy(true);
    onUpdateStatus(
      targetId,
      "Verified/Closed",
      "Issue verified as resolved by the reporting citizen.",
    );
    setBusy(false);
  };

  const handleReopen = () => {
    if (!targetId || busy) return;
    setBusy(true);
    onUpdateStatus(
      targetId,
      "Reported",
      "Citizen reports the issue was not fully resolved and reopened it.",
    );
    setBusy(false);
  };

  const handleSend = async () => {
    const text = commentText.trim();
    if (!text || sendingComment) return;
    setSendingComment(true);
    try {
      const saved = await onAddComment(targetId, { text });
      setComments((prev) => [saved, ...prev]);
      setCommentText("");
    } catch (err) {
      alert("Comment failed to post — check that the backend is running.");
    } finally {
      setSendingComment(false);
    }
  };

  const handleFlagSubmit = async (reason, note) => {
    setFlagSubmitting(true);
    try {
      await onFlagIssue(targetId, reason, note);
    } catch (err) {
      // Alert already surfaced by the handler; just close.
    } finally {
      setFlagVisible(false);
      setFlagSubmitting(false);
    }
  };

  return (
    <View style={styles.root}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <View style={styles.topBarLeft}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={onBack}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Icon name="arrow_back" size={22} color={COLORS.onSurfaceVariant} />
          </TouchableOpacity>
          <Text style={styles.topBarTitle}>{t("tabs.issues")}</Text>
        </View>
        <View style={styles.topBarRight}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => setFlagVisible(true)}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Icon name="flag" size={20} color={COLORS.onSurfaceVariant} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Info */}
        <View style={styles.headerSection}>
          <View style={styles.headerLeft}>
            <StatusBadge status={issue.status} />
            <Text style={styles.issueTitle}>{issue.title}</Text>
            <Text style={styles.issueId}>#{issue.ticketId || issue.id || issue._id}</Text>
          </View>
          <View style={styles.categoryIcon}>
            <Icon name="construction" size={24} color={COLORS.onPrimaryContainer} />
          </View>
        </View>

        {/* Moderation flag banner */}
        {issue.status === "Flagged" && (
          <View style={styles.flaggedBanner}>
            <Icon name="flag" size={16} color={COLORS.error} />
            <Text style={styles.flaggedBannerText}>{t("detail.flaggedNotice")}</Text>
          </View>
        )}

        {/* Engagement row */}
        <View style={styles.engageRow}>
          <TouchableOpacity
            style={[
              styles.engageBtn,
              upvoted && { backgroundColor: COLORS.primaryFixed },
            ]}
            onPress={() => onUpvote && onUpvote(targetId)}
            activeOpacity={0.75}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Icon
              name="thumb_up"
              size={18}
              color={upvoted ? COLORS.primary : COLORS.onSurfaceVariant}
            />
            <Text
              style={[
                styles.engageText,
                upvoted && { color: COLORS.primary, fontWeight: "700" },
              ]}
            >
              {issue.upvotes || 0} {upvoted ? t("feed.upvoted") : t("feed.upvote")}
            </Text>
          </TouchableOpacity>
          <View style={styles.engageBtn}>
            <Icon name="chat_bubble" size={17} color={COLORS.onSurfaceVariant} />
            <Text style={styles.engageText}>
              {comments.length} {t("feed.comments")}
            </Text>
          </View>
        </View>

        {/* Assignment Info */}
        <View style={styles.assignGrid}>
          <View style={styles.assignItem}>
            <Text style={styles.assignLabel}>{t("detail.assignedTo").toUpperCase()}</Text>
            <View style={styles.assignValue}>
              <Icon name="domain" size={16} color={COLORS.primary} />
              <Text style={styles.assignText}>{issue.department}</Text>
            </View>
          </View>
          <View style={styles.assignItem}>
            <Text style={styles.assignLabel}>
              {t("detail.estResolution").toUpperCase()}
            </Text>
            <View style={styles.assignValue}>
              <Icon name="calendar_today" size={16} color={COLORS.primary} />
              <Text style={styles.assignText}>
                {t("detail.hoursRemaining", { n: issue.slaHoursRemaining })}
              </Text>
            </View>
          </View>
        </View>

        {/* Status Timeline */}
        <View style={[styles.timelineCard, SHADOWS.card]}>
          <Text style={styles.timelineTitle}>{t("detail.liveProgress")}</Text>
          <View style={styles.timeline}>
            {[...STATUS_LIFECYCLE].reverse().map((status, idx) => {
              const reverseIdx = STATUS_LIFECYCLE.length - 1 - idx;
              const isDone = reverseIdx < currentIdx;
              const isCurrent = reverseIdx === currentIdx;
              const isFuture = reverseIdx > currentIdx;
              const timelineEntry = issue.timeline?.find(
                (entry) => entry.status === status,
              );

              return (
                <View
                  key={status}
                  style={[styles.timelineItem, isFuture && { opacity: 0.4 }]}
                >
                  {idx < STATUS_LIFECYCLE.length - 1 && (
                    <View
                      style={[
                        styles.timelineLine,
                        isDone && { backgroundColor: COLORS.secondary },
                        isCurrent && { backgroundColor: COLORS.surfaceVariant },
                      ]}
                    />
                  )}
                  <View
                    style={[
                      styles.timelineDot,
                      isDone && { backgroundColor: COLORS.secondary },
                      isCurrent && { backgroundColor: COLORS.primary },
                      isFuture && {
                        backgroundColor: COLORS.surfaceContainerHighest,
                        borderWidth: 2,
                        borderColor: COLORS.outlineVariant,
                      },
                    ]}
                  >
                    {isDone && <Icon name="check" size={12} color={COLORS.onSecondary} />}
                    {isCurrent && <Icon name="sync" size={12} color={COLORS.onPrimary} />}
                  </View>
                  <View style={styles.timelineText}>
                    <Text
                      style={[
                        styles.timelineStatus,
                        isCurrent && { color: COLORS.primary, fontWeight: "700" },
                      ]}
                    >
                      {t(STATUS_KEY[status] || "detail.statusReported")}
                    </Text>
                    {timelineEntry && (
                      <>
                        <Text style={styles.timelineNote}>{timelineEntry.note}</Text>
                        <Text style={styles.timelineTime}>{timelineEntry.time}</Text>
                      </>
                    )}
                    {isFuture && !timelineEntry && (
                      <Text style={styles.timelineNote}>{t("detail.pending")}</Text>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Field Updates */}
        {(() => {
          const mediaItems = Array.isArray(issue.media) ? issue.media : [];
          const photos = mediaItems.filter((m) => m && m.type === "image");
          const videos = mediaItems.filter((m) => m && m.type === "video");
          if (mediaItems.length === 0 && !issue.photoUrl && !issue.resolutionPhotoUrl)
            return null;
          const mediaLabel =
            photos.length && videos.length
              ? `${t("detail.photoCount", { n: photos.length })} · ${t("detail.videoCount", { n: videos.length })}`
              : photos.length
                ? t("detail.photoCount", { n: photos.length })
                : videos.length
                  ? t("detail.videoCount", { n: videos.length })
                  : t("detail.photoCount", {
                      n: issue.photoUrl && issue.resolutionPhotoUrl ? 2 : 1,
                    });
          return (
            <View style={styles.fieldSection}>
              <View style={styles.fieldHeader}>
                <Text style={styles.fieldTitle}>{t("detail.fieldUpdates")}</Text>
                <Text style={styles.fieldCount}>{mediaLabel}</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {mediaItems.map((m, i) =>
                  m.type === "video" ? (
                    <VideoEvidence key={`ev-${i}`} item={m} />
                  ) : (
                    <View key={`ev-${i}`} style={[styles.fieldPhoto, SHADOWS.card]}>
                      <Image
                        source={{ uri: resolveMediaUrl(m.url) }}
                        style={styles.fieldPhotoImg}
                      />
                    </View>
                  ),
                )}
                {mediaItems.length === 0 && issue.photoUrl && (
                  <View style={[styles.fieldPhoto, SHADOWS.card]}>
                    <Image
                      source={{ uri: resolveMediaUrl(issue.photoUrl) }}
                      style={styles.fieldPhotoImg}
                    />
                  </View>
                )}
                {issue.resolutionPhotoUrl && (
                  <View style={[styles.fieldPhoto, SHADOWS.card]}>
                    <Image
                      source={{ uri: resolveMediaUrl(issue.resolutionPhotoUrl) }}
                      style={styles.fieldPhotoImg}
                    />
                  </View>
                )}
              </ScrollView>
            </View>
          );
        })()}

        {/* Officer Feedback */}
        {issue.assignedWorker && (
          <View style={styles.officerSection}>
            <Text style={styles.officerTitle}>{t("detail.officerFeedback")}</Text>
            <View style={styles.officerMsg}>
              <View style={styles.officerAvatar}>
                <Icon name="person" size={18} color={COLORS.primary} />
              </View>
              <View style={styles.officerBubble}>
                <View style={styles.officerBubbleTop}>
                  <Text style={styles.officerName}>{issue.assignedWorker.name}</Text>
                </View>
                <Text style={styles.officerText}>{t("detail.officerDeployed")}</Text>
              </View>
            </View>
          </View>
        )}

        {/* Comments */}
        <View style={styles.commentsSection}>
          <View style={styles.commentsHeader}>
            <Text style={styles.commentsTitle}>{t("detail.commentsTitle")}</Text>
            <Text style={styles.commentsCount}>{comments.length}</Text>
          </View>

          {commentsLoading ? (
            <View style={styles.commentsLoading}>
              <ActivityIndicator color={COLORS.primary} size="small" />
            </View>
          ) : comments.length === 0 ? (
            <Text style={styles.commentsEmpty}>{t("detail.noComments")}</Text>
          ) : (
            comments.map((comment) => (
              <CommentItem key={comment._id || comment.id} comment={comment} />
            ))
          )}

          {/* Composer */}
          <View style={styles.composer}>
            <TextInput
              style={styles.composerInput}
              placeholder={t("detail.commentPlaceholder")}
              placeholderTextColor={COLORS.outline}
              value={commentText}
              onChangeText={setCommentText}
              multiline
              maxLength={MAX_COMMENT_LENGTH}
            />
            <TouchableOpacity
              style={[
                styles.sendBtn,
                (!commentText.trim() || sendingComment) && { opacity: 0.5 },
              ]}
              onPress={handleSend}
              disabled={!commentText.trim() || sendingComment}
              activeOpacity={0.85}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Icon name="send" size={18} color={COLORS.onPrimary} />
            </TouchableOpacity>
          </View>
          <Text style={styles.composerHint}>
            {t("detail.commentCharLimit", { n: commentText.length })}
          </Text>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Bottom Action (verify / reopen) */}
      {canVerify && (
        <View style={styles.bottomAction}>
          <TouchableOpacity
            style={[styles.verifyBtn, busy && { opacity: 0.6 }]}
            onPress={handleVerify}
            disabled={busy}
            activeOpacity={0.85}
          >
            <Icon name="verified" size={20} color={COLORS.onPrimary} />
            <Text style={styles.verifyBtnText}>{t("detail.verifyResolution")}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.reopenBtn}
            onPress={handleReopen}
            disabled={busy}
            activeOpacity={0.85}
          >
            <Icon name="replay" size={20} color={COLORS.onSurfaceVariant} />
            <Text style={styles.reopenBtnText}>{t("detail.notResolvedReopen")}</Text>
          </TouchableOpacity>
          <Text style={styles.verifyHint}>{t("detail.verifyHint")}</Text>
        </View>
      )}
      {issue.status === "Verified/Closed" && (
        <View style={styles.bottomAction}>
          <View style={[styles.verifyBtn, { backgroundColor: COLORS.secondary }]}>
            <Icon name="check_circle" size={20} color={COLORS.onPrimary} />
            <Text style={styles.verifyBtnText}>{t("detail.resolutionVerified")}</Text>
          </View>
          <Text style={styles.verifyHint}>{t("detail.verifiedHint")}</Text>
        </View>
      )}

      <FlagModal
        visible={flagVisible}
        issueTitle={issue.title}
        onClose={() => setFlagVisible(false)}
        onSubmit={handleFlagSubmit}
        submitting={flagSubmitting}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },

  // Top Bar
  topBar: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.outlineVariant,
  },
  topBarLeft: { flexDirection: "row", alignItems: "center", gap: 16 },
  topBarRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  topBarTitle: { ...FONTS.headlineMdMobile, color: COLORS.primary },

  content: { padding: 16 },

  // Header
  headerSection: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  headerLeft: { flex: 1, gap: 8 },
  issueTitle: { ...FONTS.headlineMdMobile, color: COLORS.onSurface, marginTop: 4 },
  issueId: { ...FONTS.labelMd, color: COLORS.outline, letterSpacing: 1 },
  categoryIcon: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  flaggedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.errorContainer,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
  },
  flaggedBannerText: {
    ...FONTS.bodyMd,
    color: COLORS.onErrorContainer,
    flex: 1,
  },

  // Engagement row
  engageRow: { flexDirection: "row", gap: 8, marginBottom: 20 },
  engageBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: COLORS.surfaceContainerLowest,
  },
  engageText: { ...FONTS.labelMd, color: COLORS.onSurfaceVariant },

  // Assignment Grid
  assignGrid: {
    flexDirection: "row",
    gap: 16,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: COLORS.outlineVariant,
    marginBottom: 24,
  },
  assignItem: { flex: 1, gap: 4 },
  assignLabel: {
    ...FONTS.labelSm,
    color: COLORS.outline,
    textTransform: "uppercase",
    letterSpacing: 2,
  },
  assignValue: { flexDirection: "row", alignItems: "center", gap: 6 },
  assignText: { ...FONTS.labelLg, color: COLORS.onSurface, fontWeight: "700" },

  // Timeline
  timelineCard: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.xl,
    padding: 24,
    marginBottom: 24,
  },
  timelineTitle: { ...FONTS.labelLg, color: COLORS.onSurface, marginBottom: 24 },
  timeline: { gap: 24 },
  timelineItem: { flexDirection: "row", gap: 16 },
  timelineLine: {
    position: "absolute",
    left: 11,
    top: 24,
    bottom: -24,
    width: 2,
    backgroundColor: COLORS.surfaceVariant,
  },
  timelineDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  timelineText: { flex: 1 },
  timelineStatus: { ...FONTS.labelLg, color: COLORS.onSurface },
  timelineNote: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, marginTop: 2 },
  timelineTime: { ...FONTS.labelSm, color: COLORS.outline, marginTop: 2 },

  // Field Updates
  fieldSection: { marginBottom: 24 },
  fieldHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  fieldTitle: { ...FONTS.labelLg, color: COLORS.onSurface },
  fieldCount: {
    ...FONTS.labelSm,
    color: COLORS.primary,
    textTransform: "uppercase",
    fontWeight: "700",
    letterSpacing: 2,
  },
  fieldPhoto: {
    width: 192,
    height: 108,
    borderRadius: RADIUS.xl,
    overflow: "hidden",
    marginRight: 16,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
  },
  fieldPhotoImg: { width: "100%", height: "100%", resizeMode: "cover" },
  videoPlaceholder: {
    backgroundColor: COLORS.surfaceContainerHigh,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  videoErrorText: {
    ...FONTS.labelSm,
    color: COLORS.outline,
    textAlign: "center",
    paddingHorizontal: 8,
  },
  videoBackText: {
    ...FONTS.labelSm,
    color: COLORS.primary,
    fontWeight: "700",
    marginTop: 2,
  },
  videoPlayBadge: {
    position: "absolute",
    alignSelf: "center",
    top: "50%",
    marginTop: -20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "rgba(255, 255, 255, 0.8)",
  },
  videoDurationBadge: {
    position: "absolute",
    left: 8,
    bottom: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
    backgroundColor: "rgba(0, 0, 0, 0.65)",
  },
  videoDurationText: { ...FONTS.labelSm, color: COLORS.onPrimary, fontWeight: "700" },

  // Officer
  officerSection: { gap: 16, marginBottom: 24 },
  officerTitle: { ...FONTS.labelLg, color: COLORS.onSurface },
  officerMsg: { flexDirection: "row", gap: 12 },
  officerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primaryContainer + "50",
    alignItems: "center",
    justifyContent: "center",
  },
  officerBubble: {
    flex: 1,
    backgroundColor: COLORS.surfaceContainer,
    padding: 16,
    borderRadius: 16,
    borderTopLeftRadius: 0,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
  },
  officerBubbleTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  officerName: { ...FONTS.labelMd, color: COLORS.onSurface, fontWeight: "700" },
  officerText: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant },

  // Comments
  commentsSection: { marginBottom: 24 },
  commentsHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
  },
  commentsTitle: { ...FONTS.labelLg, color: COLORS.onSurface },
  commentsCount: {
    ...FONTS.labelMd,
    color: COLORS.primary,
    fontWeight: "700",
    backgroundColor: COLORS.primaryFixed,
    borderRadius: RADIUS.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  commentsLoading: { paddingVertical: 16, alignItems: "center" },
  commentsEmpty: { ...FONTS.bodyMd, color: COLORS.onSurfaceVariant, marginBottom: 12 },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 8 },
  composerInput: {
    flex: 1,
    ...FONTS.bodyMd,
    color: COLORS.onSurface,
    backgroundColor: COLORS.surfaceContainerLow,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 42,
    maxHeight: 100,
    textAlignVertical: "top",
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  composerHint: {
    ...FONTS.labelSm,
    color: COLORS.outline,
    marginTop: 4,
    textAlign: "right",
  },

  // Bottom Action
  bottomAction: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderTopWidth: 1,
    borderTopColor: COLORS.outlineVariant,
    padding: 16,
  },
  verifyBtn: {
    height: 48,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.xl,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  verifyBtnText: { ...FONTS.labelLg, color: COLORS.onPrimary },
  reopenBtn: {
    height: 48,
    marginTop: 10,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.xl,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: COLORS.surfaceContainerLowest,
  },
  reopenBtnText: { ...FONTS.labelLg, color: COLORS.onSurfaceVariant, fontWeight: "700" },
  verifyHint: {
    ...FONTS.labelSm,
    color: COLORS.outline,
    textAlign: "center",
    marginTop: 8,
  },
});

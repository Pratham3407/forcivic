import React from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cx } from "../../utils/cx";

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  /** Pinned below the scroll area, e.g. a submit Button. */
  footer?: React.ReactNode;
  testID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Bottom sheet.
 *
 * Follows the FlagModal/OptionPicker skeleton -- transparent Modal, slide
 * animation, opaque absolute-fill scrim, press blocker over the content so a tap
 * inside cannot dismiss -- and adds the two things both of those are missing:
 * bottom safe-area padding, and `Keyboard.dismiss()` on a backdrop tap. Android
 * back is wired through `onRequestClose`, and the sheet is marked
 * `accessibilityViewIsModal` so focus does not escape to the screen behind.
 */
export default function Sheet({
  visible,
  onClose,
  title,
  children,
  footer,
  testID,
  className,
  style,
}: SheetProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onShow={() => Keyboard.dismiss()}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1 justify-end"
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="close"
          onPress={() => {
            Keyboard.dismiss();
            onClose();
          }}
          className="absolute inset-0 bg-neutral/60"
        />

        <View
          testID={testID}
          accessibilityViewIsModal
          className={cx(
            "max-h-[88%] rounded-t-sheet bg-base-100 pb-2",
            className,
          )}
          style={[
            { paddingBottom: Math.max(insets.bottom, 12) },
            style,
          ]}
        >
          <View className="items-center pb-1 pt-2">
            <View className="h-1 w-10 rounded-full bg-base-300" />
          </View>

          {title ? (
            <Text className="px-4 pb-2 text-title text-base-content">
              {title}
            </Text>
          ) : null}

          {/* Swallow taps so only the scrim dismisses the sheet. */}
          <Pressable onPress={() => {}} className="px-4">
            {children}
          </Pressable>

          {footer ? <View className="px-4 pt-3">{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
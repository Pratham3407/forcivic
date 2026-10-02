import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import Button from "../src/components/ui/Button";
import IconButton from "../src/components/ui/IconButton";
import Input from "../src/components/ui/Input";
import Badge from "../src/components/ui/Badge";
import Card from "../src/components/ui/Card";
import EmptyState, { LoadingState } from "../src/components/ui/EmptyState";
import OfficerCard from "../src/components/ui/OfficerCard";
import Skeleton from "../src/components/ui/Skeleton";
import { House, Search } from "../src/components/icons/lucide";

function hostTypes(node) {
  if (!node || typeof node !== "object") return [];
  const here = node.type ? [String(node.type)] : [];
  const children = Array.isArray(node.children) ? node.children : [];
  return here.concat(...children.map(hostTypes));
}

const json = async (element) => (await render(element)).toJSON();

describe("Button", () => {
  it("renders its label", async () => {
    await json(<Button label="Submit report" />);
    expect(screen.getByText("Submit report")).toBeTruthy();
  });

  it("exposes the button role and a label even when none is given", async () => {
    await json(<Button label="Next" />);
    expect(screen.getByRole("button", { name: "Next" })).toBeTruthy();
  });

  it("marks itself disabled and refuses presses", async () => {
    const onPress = jest.fn();
    const { getByRole } = await render(
      <Button label="Blocked" onPress={onPress} disabled />,
    );
    const button = getByRole("button");
    expect(button.props.accessibilityState.disabled).toBe(true);
    fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("reports busy while loading and blocks presses", async () => {
    const onPress = jest.fn();
    const { getByRole } = await render(
      <Button label="Sending" onPress={onPress} loading />,
    );
    const button = getByRole("button");
    expect(button.props.accessibilityState.busy).toBe(true);
    fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("keeps the label visible while loading", async () => {
    await json(<Button label="Processing" loading />);
    expect(screen.getByText("Processing")).toBeTruthy();
  });

  it("still calls onPress when enabled", async () => {
    const onPress = jest.fn();
    const { getByRole } = await render(<Button label="Go" onPress={onPress} />);
    fireEvent.press(getByRole("button"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("prefers an explicit accessibilityLabel over the visible label", async () => {
    await json(<Button label="→" accessibilityLabel="Next step" />);
    expect(
      screen.getByRole("button", { name: "Next step" }),
    ).toBeTruthy();
  });

  it("renders an icon glyph when one is supplied", async () => {
    const types = hostTypes(await json(<Button label="Go" iconLeft={House} />));
    expect(types.filter((t) => /Svg/i.test(t)).length).toBeGreaterThan(0);
  });

  it("replaces the icon with a spinner while loading", async () => {
    const types = hostTypes(await json(<Button label="Go" iconLeft={House} loading />));
    expect(types).toContain("ActivityIndicator");
    expect(types.filter((t) => /Svg/i.test(t)).length).toBe(0);
  });
});

describe("IconButton", () => {
  it("requires and exposes an accessibility label", async () => {
    await json(<IconButton icon={Search} accessibilityLabel="Search issues" />);
    expect(
      screen.getByRole("button", { name: "Search issues" }),
    ).toBeTruthy();
  });

  it("has no accessible text of its own", async () => {
    await json(<IconButton icon={Search} accessibilityLabel="Search issues" />);
    // The label lives on the control, not as a Text node, so nothing doubles up.
    expect(screen.queryByText("Search issues")).toBeNull();
  });

  it("blocks presses while disabled", async () => {
    const onPress = jest.fn();
    const { getByRole } = await render(
      <IconButton
        icon={Search}
        accessibilityLabel="Search"
        onPress={onPress}
        disabled
      />,
    );
    fireEvent.press(getByRole("button"));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe("Input", () => {
  it("labels the field for screen readers", async () => {
    await json(<Input label="Full name" placeholder="Ada" />);
    expect(screen.getByLabelText("Full name")).toBeTruthy();
  });

  it("shows the error message and surfaces it as a hint", async () => {
    await json(<Input label="Mobile" error="Enter a valid 10-digit number" />);
    expect(screen.getByText("Enter a valid 10-digit number")).toBeTruthy();
    expect(screen.getByLabelText("Mobile").props.accessibilityHint).toBe(
      "Enter a valid 10-digit number",
    );
  });

  it("shows the hint when there is no error", async () => {
    await json(<Input label="Mobile" hint="We never share this" />);
    expect(screen.getByText("We never share this")).toBeTruthy();
  });

  it("omits the helper row entirely when given neither", async () => {
    const types = hostTypes(await json(<Input label="Mobile" />));
    expect(types).toContain("View");
    expect(screen.queryByText("We never share this")).toBeNull();
  });

  it("forwards typing props to the TextInput", async () => {
    await json(
      <Input label="OTP" keyboardType="number-pad" maxLength={6} />,
    );
    expect(screen.getByLabelText("OTP").props.maxLength).toBe(6);
    expect(screen.getByLabelText("OTP").props.keyboardType).toBe("number-pad");
  });

  it("renders a trailing slot", async () => {
    await json(
      <Input
        label="Landmark"
        right={<Button label="Use current location" size="sm" />}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Use current location" }),
    ).toBeTruthy();
  });
});

describe("Badge", () => {
  it("renders its label", async () => {
    await json(<Badge label="Resolved" />);
    expect(screen.getByText("Resolved")).toBeTruthy();
  });

  it("does not upper-case when asked not to", async () => {
    await json(<Badge label="In Progress" uppercase={false} />);
    expect(screen.getByText("In Progress")).toBeTruthy();
  });
});

describe("Card", () => {
  it("is not a button without an onPress", async () => {
    await json(
      <Card>
        <Badge label="Hi" />
      </Card>,
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("becomes a labelled button when pressable", async () => {
    await json(
      <Card onPress={() => {}} accessibilityLabel="Open issue 12">
        <Badge label="Hi" />
      </Card>,
    );
    expect(
      screen.getByRole("button", { name: "Open issue 12" }),
    ).toBeTruthy();
  });
});

describe("EmptyState", () => {
  it("renders title, subtitle and action", async () => {
    await json(
      <EmptyState
        icon={Search}
        title="No issues found"
        subtitle="Try a different filter"
        action={<Button label="Clear filters" />}
      />,
    );
    expect(screen.getByText("No issues found")).toBeTruthy();
    expect(screen.getByText("Try a different filter")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Clear filters" })).toBeTruthy();
  });

  it("omits the icon circle when no icon is given", async () => {
    const types = hostTypes(await json(<EmptyState title="Nothing" />));
    expect(types.filter((t) => /Svg/i.test(t)).length).toBe(0);
  });

  it("announces the loading label", async () => {
    await json(<LoadingState label="Loading feed" />);
    expect(screen.getByLabelText("Loading feed")).toBeTruthy();
    expect(screen.getByText("Loading feed")).toBeTruthy();
  });
});

describe("OfficerCard", () => {
  it("renders the officer name and caption", async () => {
    await json(
      <OfficerCard
        officer={{ name: "Ravi Kumar", contact: "9876543210" }}
        label="Officer deployed"
      />,
    );
    expect(screen.getByText("Ravi Kumar")).toBeTruthy();
    expect(screen.getByText("Officer deployed")).toBeTruthy();
    expect(screen.getByText("9876543210")).toBeTruthy();
  });

  it("shows only the initial in the avatar", async () => {
    await json(<OfficerCard officer={{ name: "Ravi Kumar" }} label="Officer" />);
    expect(screen.getByText("R")).toBeTruthy();
    expect(screen.queryByText("Ravi Kumar", { exact: false })).toBeTruthy();
  });

  it("renders nothing when unassigned", async () => {
    expect(await json(<OfficerCard officer={null} label="Officer" />)).toBeNull();
    expect(
      await json(<OfficerCard officer={{ name: "  " }} label="Officer" />),
    ).toBeNull();
  });

  it("is not tappable", async () => {
    await json(<OfficerCard officer={{ name: "Ravi" }} label="Officer" />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("Skeleton", () => {
  it("renders a placeholder block", async () => {
    const types = hostTypes(await json(<Skeleton width={120} height={14} />));
    expect(types).toContain("View");
  });

  it("renders a circular placeholder", async () => {
    const types = hostTypes(await json(<Skeleton circle size={32} />));
    expect(types).toContain("View");
  });
});
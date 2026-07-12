import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const useUserProfileQuery = vi.fn();
vi.mock("@/page-actions/profile-actions", () => ({
  useUserProfileQuery: () => useUserProfileQuery(),
}));

import { UserProfileView } from "./user-profile-view";

afterEach(() => vi.clearAllMocks());

const profile = {
  fullName: "James Vand",
  firstName: "James",
  lastName: "Vand",
  nickName: "James",
  mobileNumber: "94756921275",
  status: "Active",
  lastLoginAt: "2026-07-12T09:07:27.718",
  cif: "8900098887",
  emailVerified: true,
  phoneVerified: false,
  memberships: [
    {
      organisationId: "org-1",
      organisationName: "James Corp",
      roleName: "OrganisationOwner",
      organisationRole: "MERCHANT",
    },
  ],
};

describe("UserProfileView", () => {
  it("shows a loading state on the first fetch (visible + announced)", () => {
    useUserProfileQuery.mockReturnValue({ isPending: true, isError: false });
    render(<UserProfileView />);
    expect(screen.getAllByText("Loading profile…").length).toBeGreaterThan(0);
    expect(screen.getByRole("status")).toHaveTextContent("Loading profile…");
  });

  it("shows an error with a retry action", () => {
    useUserProfileQuery.mockReturnValue({
      isPending: false,
      isError: true,
      error: new Error("boom"),
      refetch: vi.fn(),
    });
    render(<UserProfileView />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("renders the profile details and organisation", () => {
    useUserProfileQuery.mockReturnValue({ isPending: false, isError: false, data: profile });
    render(<UserProfileView />);
    expect(screen.getByText("James Vand")).toBeInTheDocument();
    expect(screen.getByText("94756921275")).toBeInTheDocument();
    expect(screen.getByText("8900098887")).toBeInTheDocument();
    expect(screen.getByText("James Corp")).toBeInTheDocument();
    expect(screen.getByText("OrganisationOwner")).toBeInTheDocument();
    // Email verified → "Verified"; phone not → "Not verified"
    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(screen.getByText("Not verified")).toBeInTheDocument();
  });
});

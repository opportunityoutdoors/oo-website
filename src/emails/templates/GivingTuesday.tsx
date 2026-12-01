import { Heading, Hr, Text } from "@react-email/components";
import * as React from "react";
import { EmailLayout } from "../Layout";
import { BrandButton, P } from "../components";
import { colors, fontFamily } from "../theme";

// Giving Tuesday appeal, 2026-12-01. Sent once as a Resend Broadcast to the General
// segment. Copy agreed with John the same day: his opening, a $1,000 goal, Evan's
// signature, and a P.S. asking readers to forward it to someone who could mentor.

export interface GivingTuesdayProps {
  /** "{{{FIRST_NAME|there}}}" for the broadcast. A real name for a test send. */
  firstName: string;
  donateUrl: string;
  mentorUrl: string;
  /** Pass "{{{RESEND_UNSUBSCRIBE_URL}}}" for Resend broadcasts. */
  unsubscribeUrl?: string;
}

export function GivingTuesday({ firstName, donateUrl, mentorUrl, unsubscribeUrl }: GivingTuesdayProps) {
  return (
    <EmailLayout
      preview="More than 20 new hunters and anglers went into the field with a mentor this year."
      variant="marketing"
      unsubscribeUrl={unsubscribeUrl}
    >
      <Text
        style={{
          color: colors.gold,
          fontFamily,
          fontSize: "13px",
          fontWeight: 700,
          letterSpacing: "2px",
          textTransform: "uppercase",
          margin: "0 0 8px",
        }}
      >
        Giving Tuesday · December 1
      </Text>
      <Heading
        as="h1"
        style={{
          color: colors.nearBlack,
          fontFamily,
          fontSize: "24px",
          fontWeight: 800,
          lineHeight: "1.25",
          margin: "0 0 20px",
        }}
      >
        Help a new hunter take the first step
      </Heading>

      <P>Hi {firstName},</P>
      <P>
        This past year, more than 20 new and aspiring hunters and anglers went into the field with the help of
        an Opportunity Outdoors mentor. Next year we want to double that number, and the only way to do that is
        with your help.
      </P>
      <P>
        Today is Giving Tuesday, and our goal is <strong>$1,000</strong>. A gift of $25, $50 or $100 makes a
        difference. A monthly gift helps all year.
      </P>

      <BrandButton href={donateUrl}>Give on Giving Tuesday</BrandButton>

      <Text
        style={{
          color: colors.muted,
          fontFamily,
          fontSize: "13px",
          textAlign: "center",
          margin: "0 0 24px",
        }}
      >
        You&apos;ll get a tax receipt by email.
      </Text>

      <P style={{ margin: "0 0 4px" }}>Thank you,</P>
      <P style={{ margin: "0 0 24px" }}>
        <strong>Evan Trebilcock</strong>
        <br />
        President &amp; Co-Founder, Opportunity Outdoors
      </P>

      <Hr style={{ borderColor: colors.warmGray, margin: "0 0 20px" }} />

      <P>
        <strong>P.S.</strong> Doubling takes more mentors too. Know a hunter or angler who would give a weekend
        to teach? Forward them this email.
      </P>
      <BrandButton href={mentorUrl} variant="outline">
        Become a Mentor
      </BrandButton>
    </EmailLayout>
  );
}

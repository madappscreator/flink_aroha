import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth-context";
import {
  ChevronLeft, ChevronDown, ChevronUp, Mail, MessageCircle,
  Coins, Video, ShieldAlert, UserX, RefreshCw, HelpCircle, ExternalLink,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

import type { ElementType } from "react";

interface FaqItem {
  question: string;
  answer: string;
  icon: ElementType;
}

const FAQ: FaqItem[] = [
  {
    icon: Coins,
    question: "How do coins work?",
    answer:
      "Men purchase coins through the app (₹ INR via Razorpay). Coins are spent to video call female hosts — the rate depends on the host's level (35–75 coins/min). Female hosts earn 40% of coins spent in their calls, which can be withdrawn.",
  },
  {
    icon: Video,
    question: "Why can't I start a video call?",
    answer:
      "You need enough coins to cover at least the first minute of the call. Check your wallet balance and top up if needed. Also ensure your camera and microphone permissions are granted in your browser settings.",
  },
  {
    icon: RefreshCw,
    question: "I purchased coins but they didn't appear.",
    answer:
      "Coins are credited immediately after a successful payment. If they haven't appeared, wait 30 seconds and pull-to-refresh your wallet. If still missing after 2 minutes, contact support with your payment ID from your bank statement.",
  },
  {
    icon: Video,
    question: "What are random calls and video cards?",
    answer:
      "Random calls are free 30-second calls with an online woman. You get one free random-call card per day. You can also earn video cards through the Day 7 streak bonus. Cards are consumed when you start a random call.",
  },
  {
    icon: ShieldAlert,
    question: "How do I report inappropriate behaviour?",
    answer:
      "Tap the three-dot menu on any profile or during a call to Report or Block that user. Our safety team reviews all reports within 24 hours. You can also email support@flinkaroha.com directly.",
  },
  {
    icon: UserX,
    question: "How do I block someone?",
    answer:
      "Open the user's profile page, tap the three-dot menu in the top-right corner, and select Block. Blocked users won't be able to call you or see you in Discover. You can manage your block list in Settings → Blocked Users.",
  },
  {
    icon: Coins,
    question: "How do I withdraw my earnings?",
    answer:
      "Female hosts can request a payout from the Earnings tab. Minimum first withdrawal is 500 coins (~₹200). Subsequent withdrawals require 200 coins (~₹80). Payouts are processed within 5–7 business days via UPI or bank transfer. KYC verification is required.",
  },
  {
    icon: RefreshCw,
    question: "How does the daily streak work?",
    answer:
      "Log in and claim your reward every day to build a streak. For women, streaks give bonus coins (up to 5 on Day 7). For men, streaks unlock a 5% discount on your next coin purchase. Day 7 also grants video call cards for both genders.",
  },
  {
    icon: HelpCircle,
    question: "My account was suspended. What do I do?",
    answer:
      "Suspensions are issued for violating our community guidelines (harassment, nudity, sharing personal contacts, etc.). Suspensions typically last 7 days. For a review or appeal, email support@flinkaroha.com with your registered email address.",
  },
];

function FaqCard({ item }: { item: FaqItem }) {
  const [open, setOpen] = useState(false);
  const Icon = item.icon;

  return (
    <button
      onClick={() => setOpen((o) => !o)}
      className="w-full text-left rounded-xl border border-border/60 bg-card transition-colors hover:bg-muted/30"
    >
      <div className="flex items-center gap-3 px-5 py-4">
        <div className="p-1.5 rounded-lg bg-muted shrink-0">
          <Icon className="w-4 h-4 text-muted-foreground" />
        </div>
        <p className="flex-1 font-medium text-sm">{item.question}</p>
        {open ? (
          <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
        )}
      </div>
      {open && (
        <div className="px-5 pb-4">
          <div className="pt-1 border-t border-border/40">
            <p className="text-sm text-muted-foreground leading-relaxed mt-3">{item.answer}</p>
          </div>
        </div>
      )}
    </button>
  );
}

export default function HelpSupport() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();

  const supportEmail = "support@flinkaroha.com";

  const mailtoGeneral = `mailto:${supportEmail}?subject=${encodeURIComponent("Support Request")}&body=${encodeURIComponent(
    `Hi Flink Aroha Support,\n\n[Describe your issue here]\n\n---\nUID: ${user?.uid ?? "unknown"}\nEmail: ${user?.email ?? "unknown"}`
  )}`;

  const mailtoFeedback = `mailto:${supportEmail}?subject=${encodeURIComponent("Feedback / Bug Report")}&body=${encodeURIComponent(
    `Hi team,\n\n[Describe the feedback or bug]\n\n---\nUID: ${user?.uid ?? "unknown"}`
  )}`;

  return (
    <div className="pb-24">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-5 pb-4 border-b border-border/50">
        <button onClick={() => setLocation("/profile/me")} className="p-2 rounded-full hover:bg-muted transition-colors">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-xl font-bold">Help & Support</h1>
      </div>

      <div className="px-4 sm:px-6 pt-6 space-y-6">

        {/* Contact cards */}
        <div className="grid grid-cols-2 gap-3">
          <a href={mailtoGeneral}>
            <Card className="border-none shadow-sm bg-gradient-to-br from-orange-400/15 to-violet-600/15 hover:from-orange-400/25 hover:to-violet-600/25 transition-colors cursor-pointer h-full">
              <CardContent className="p-5 flex flex-col items-center text-center gap-2">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 to-violet-600 flex items-center justify-center">
                  <Mail className="w-5 h-5 text-white" />
                </div>
                <p className="font-semibold text-sm">Email Support</p>
                <p className="text-xs text-muted-foreground">Response in 24–48 hrs</p>
              </CardContent>
            </Card>
          </a>

          <a href={mailtoFeedback}>
            <Card className="border-none shadow-sm bg-muted/40 hover:bg-muted/60 transition-colors cursor-pointer h-full">
              <CardContent className="p-5 flex flex-col items-center text-center gap-2">
                <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                  <MessageCircle className="w-5 h-5 text-muted-foreground" />
                </div>
                <p className="font-semibold text-sm">Send Feedback</p>
                <p className="text-xs text-muted-foreground">Bug reports & ideas</p>
              </CardContent>
            </Card>
          </a>
        </div>

        {/* Quick links */}
        <Card className="border-none shadow-sm">
          <CardContent className="p-0 divide-y divide-border/50">
            <button
              onClick={() => setLocation("/changelog")}
              className="w-full flex items-center gap-4 px-5 py-4 hover:bg-muted/50 transition-colors text-left"
            >
              <div className="flex-1">
                <p className="font-medium text-sm">What's New</p>
                <p className="text-xs text-muted-foreground mt-0.5">Version history & release notes</p>
              </div>
              <ExternalLink className="w-4 h-4 text-muted-foreground shrink-0" />
            </button>
            <a
              href={`mailto:${supportEmail}?subject=${encodeURIComponent("Safety Report")}`}
              className="w-full flex items-center gap-4 px-5 py-4 hover:bg-muted/50 transition-colors"
            >
              <div className="flex-1">
                <p className="font-medium text-sm">Report Abuse</p>
                <p className="text-xs text-muted-foreground mt-0.5">Contact our safety team</p>
              </div>
              <ExternalLink className="w-4 h-4 text-muted-foreground shrink-0" />
            </a>
          </CardContent>
        </Card>

        {/* FAQ */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider px-1">Frequently Asked Questions</h2>
          <div className="space-y-2">
            {FAQ.map((item) => (
              <FaqCard key={item.question} item={item} />
            ))}
          </div>
        </div>

        {/* Footer contact */}
        <Card className="border-none shadow-sm bg-muted/30">
          <CardContent className="p-5 text-center space-y-3">
            <p className="text-sm font-medium">Still need help?</p>
            <p className="text-xs text-muted-foreground">Our support team is available Monday–Saturday, 10 AM–7 PM IST.</p>
            <Button
              asChild
              className="rounded-full bg-gradient-to-r from-orange-400 to-violet-600 text-white border-0"
              size="sm"
            >
              <a href={mailtoGeneral}>
                <Mail className="w-4 h-4 mr-2" />
                Email us at {supportEmail}
              </a>
            </Button>
          </CardContent>
        </Card>

      </div>
    </div>
  );
}

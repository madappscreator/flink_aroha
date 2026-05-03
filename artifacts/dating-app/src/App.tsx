import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/lib/auth-context";
import { IncomingCallProvider } from "@/lib/incoming-call";
import { ThemeProvider } from "@/components/theme-provider";

// Pages
import Splash from "@/pages/splash";
import Landing from "@/pages/landing";
import UsersPage from "@/pages/users";
import HostsPage from "@/pages/hosts";
import BlogIndex from "@/pages/blog/index";
import BlogPost from "@/pages/blog/post";
import Changelog from "@/pages/changelog";
import Login from "@/pages/auth/login";
import Onboarding from "@/pages/onboarding";
import Discover from "@/pages/discover";
import ProfileView from "@/pages/profile";
import EditProfile from "@/pages/edit-profile";
import MyProfile from "@/pages/my-profile";
import Wallet from "@/pages/wallet";
import Earnings from "@/pages/earnings";
import Messages from "@/pages/messages";
import Call from "@/pages/call";
import History from "@/pages/history";
import NotFound from "@/pages/not-found";
import Layout from "@/components/layout";
import AgeGate from "@/pages/age-gate";
import BlockedUsers from "@/pages/blocked-users";
import AdminDashboard from "@/pages/admin/index";
import RateCall from "@/pages/rate-call";
import Notifications from "@/pages/notifications";
import PrivacySafety from "@/pages/privacy-safety";
import HelpSupport from "@/pages/help-support";
import GuestCall from "@/pages/guest-call";
import PrivacyPolicy from "@/pages/privacy-policy";
import TermsPage from "@/pages/terms";
import KycPage from "@/pages/kyc";

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/" component={Splash} />
      <Route path="/landing" component={Landing} />
      <Route path="/users" component={UsersPage} />
      <Route path="/hosts" component={HostsPage} />
      <Route path="/blog" component={BlogIndex} />
      <Route path="/blog/:slug" component={BlogPost} />
      <Route path="/changelog" component={Changelog} />
      <Route path="/auth/login" component={Login} />
      <Route path="/onboarding" component={Onboarding} />
      <Route path="/age-gate" component={AgeGate} />
      <Route path="/guest-call" component={GuestCall} />
      <Route path="/privacy-policy" component={PrivacyPolicy} />
      <Route path="/terms" component={TermsPage} />
      <Route path="/call/:channelName" component={Call} />
      <Route path="/admin" component={AdminDashboard} />
      <Route path="/rate-call" component={RateCall} />
      <Route path="/kyc" component={KycPage} />

      {/* All layout pages — catch-all */}
      <Route>
        <Layout>
          <Switch>
            <Route path="/discover" component={Discover} />
            <Route path="/profile/me" component={MyProfile} />
            <Route path="/profile/edit" component={EditProfile} />
            <Route path="/profile/:userId" component={ProfileView} />
            <Route path="/wallet" component={Wallet} />
            <Route path="/earnings" component={Earnings} />
            <Route path="/messages" component={Messages} />
            <Route path="/history" component={History} />
            <Route path="/blocked-users" component={BlockedUsers} />
            <Route path="/notifications" component={Notifications} />
            <Route path="/privacy-safety" component={PrivacySafety} />
            <Route path="/help-support" component={HelpSupport} />
            <Route component={NotFound} />
          </Switch>
        </Layout>
      </Route>
    </Switch>
  );
}

function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <TooltipProvider>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <IncomingCallProvider>
                <Router />
              </IncomingCallProvider>
            </WouterRouter>
            <Toaster />
          </TooltipProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;

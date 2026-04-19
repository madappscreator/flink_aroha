import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/lib/auth-context";

import NotFound from "@/pages/not-found";
import { ThemeProvider } from "@/components/theme-provider";

// Pages
import Login from "@/pages/auth/login";
import Onboarding from "@/pages/onboarding";
import Discover from "@/pages/discover";
import Profile from "@/pages/profile";
import Wallet from "@/pages/wallet";
import Earnings from "@/pages/earnings";
import Messages from "@/pages/messages";
import Call from "@/pages/call";
import History from "@/pages/history";
import Layout from "@/components/layout";

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/auth/login" component={Login} />
      <Route path="/onboarding" component={Onboarding} />
      <Route path="/call/:channelName" component={Call} />
      
      <Route path="/">
        <Layout>
          <Switch>
            <Route path="/" component={Discover} />
            <Route path="/discover" component={Discover} />
            <Route path="/profile/:userId" component={Profile} />
            <Route path="/wallet" component={Wallet} />
            <Route path="/earnings" component={Earnings} />
            <Route path="/messages" component={Messages} />
            <Route path="/history" component={History} />
            <Route component={NotFound} />
          </Switch>
        </Layout>
      </Route>
      
      <Route component={NotFound} />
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
              <Router />
            </WouterRouter>
            <Toaster />
          </TooltipProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;

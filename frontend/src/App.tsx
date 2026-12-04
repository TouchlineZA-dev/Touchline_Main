import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";

import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { AuthProvider } from "@/context/AuthContext";
import { ClubThemeProvider } from "@/context/ClubThemeContext";
import { useState } from "react";
import SplashScreen from "@/components/SplashScreen";

const queryClient = new QueryClient();

const App = () => {
  const [showSplash, setShowSplash] = useState(true);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ClubThemeProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <PwaInstallPrompt />
            {showSplash && (
              <SplashScreen onComplete={() => setShowSplash(false)} />
            )}
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<Index />} />
                {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </BrowserRouter>
          </TooltipProvider>
        </ClubThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;

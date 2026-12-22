import React, { useEffect } from "react";
import { EdgeLightOverlay } from "./components/EdgeLightOverlay";
import { HomeOverview } from "./components/HomeOverview";
import { NotchShell } from "./components/NotchShell";
import { SettingsWindow } from "./components/SettingsWindow";
import { VayliProvider, useVayli } from "./context/VayliContext";
import { AiCodingTool } from "./tools/AiCodingTool";
import { AnalyticsTool } from "./tools/AnalyticsTool";
import { CalendarTool } from "./tools/CalendarTool";
import { ClipboardTool } from "./tools/ClipboardTool";
import { ClockTool } from "./tools/ClockTool";
import { FileConverterTool } from "./tools/FileConverterTool";
import { FileShelfTool } from "./tools/FileShelfTool";
import { LinksTool } from "./tools/LinksTool";
import { MessageTool } from "./tools/MessageTool";
import { MusicTool } from "./tools/MusicTool";
import { NotesTool } from "./tools/NotesTool";
import { RevenueTool } from "./tools/RevenueTool";
import { ScreenTimeTool } from "./tools/ScreenTimeTool";
import { SystemMonitorTool } from "./tools/SystemMonitorTool";
import { TimersTool } from "./tools/TimersTool";
import { UnitConverterTool } from "./tools/UnitConverterTool";
import { VayliDropTool } from "./tools/VayliDropTool";
import { WeatherTool } from "./tools/WeatherTool";

const NotchWorkspace: React.FC = () => {
  const { activeTab, setActiveTab, settings } = useVayli();

  useEffect(() => {
    if (activeTab !== "home" && !settings.enabledTools[activeTab]) {
      setActiveTab("home");
    }
  }, [activeTab, settings.enabledTools, setActiveTab]);

  const renderContent = () => {
    if (activeTab !== "home" && !settings.enabledTools[activeTab]) {
      return <HomeOverview />;
    }
    switch (activeTab) {
      case "home":
        return <HomeOverview />;
      case "music":
        return <MusicTool />;
      case "clipboard":
        return <ClipboardTool />;
      case "file-shelf":
        return <FileShelfTool />;
      case "file-converter":
        return <FileConverterTool />;
      case "notes":
        return <NotesTool />;
      case "timers":
        return <TimersTool />;
      case "calendar":
        return <CalendarTool />;
      case "clock":
        return <ClockTool />;
      case "links":
        return <LinksTool />;
      case "unit-converter":
        return <UnitConverterTool />;
      case "message":
        return <MessageTool />;
      case "screen-time":
        return <ScreenTimeTool />;
      case "vayli-drop":
        return <VayliDropTool />;
      case "weather":
        return <WeatherTool />;
      case "system-monitor":
        return <SystemMonitorTool />;
      case "analytics":
        return <AnalyticsTool />;
      case "revenue":
        return <RevenueTool />;
      case "ai-coding":
        return <AiCodingTool />;
      default:
        return <HomeOverview />;
    }
  };

  return <NotchShell renderContent={renderContent} />;
};

export function App() {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get("mode");

  if (mode === "edge-light") {
    return <EdgeLightOverlay />;
  }

  if (mode === "settings") {
    return (
      <VayliProvider>
        <SettingsWindow />
      </VayliProvider>
    );
  }

  return (
    <VayliProvider>
      <NotchWorkspace />
    </VayliProvider>
  );
}

export default App;

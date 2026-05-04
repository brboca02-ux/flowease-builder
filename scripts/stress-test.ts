import { TrendAutomationService } from "../src/services/trends/TrendAutomationService";

async function runFinalStress() {
  const niche = { 
    niche: "Advocacia Bancária", 
    target_audience: "Endividados", 
    communication_tone: "Autoridade", 
    keywords: ["Juros abusivos", "Revisional"],
    is_adapted: true,
    user_id: "00000000-0000-0000-0000-000000000000" // Mock UUID
  };

  console.log("Running final operational stress test for 'Advocacia Bancária'...");
  const start = Date.now();
  const stats = await TrendAutomationService.runWeeklyCapture(niche as any);
  const end = Date.now();

  console.log("\n--- TEST RESULTS ---");
  console.log(`Status: ${stats.status}`);
  console.log(`Duration: ${stats.durationMs}ms`);
  console.log(`Signals: ${stats.signalsCaptured}`);
  console.log(`Failures: ${stats.failures.length}`);
  if (stats.failures.length > 0) {
    console.log(`First Failure: ${stats.failures[0].source} - ${stats.failures[0].error}`);
  }
}

runFinalStress().catch(console.error);

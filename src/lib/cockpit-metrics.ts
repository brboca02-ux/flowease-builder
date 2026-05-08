export interface CockpitMetrics {
  postsCreated: number;
  automationsExecuted: number;
  hoursSaved: number;
  estimatedSavings: number;
  efficiencyGain: number;
}

export interface MetricsOptions {
  hourlyRate?: number;
  hoursPerPost?: number;
  hoursPerAutomation?: number;
}

export function calculateCockpitMetrics(
  postsCount: number,
  automationCount: number,
  opts: MetricsOptions = {}
): CockpitMetrics {
  const {
    hourlyRate = 150,
    hoursPerPost = 2,
    hoursPerAutomation = 0.5
  } = opts;

  const hoursFromPosts = postsCount * hoursPerPost;
  const hoursFromAutomations = automationCount * hoursPerAutomation;
  const totalHoursSaved = hoursFromPosts + hoursFromAutomations;
  
  return {
    postsCreated: postsCount,
    automationsExecuted: automationCount,
    hoursSaved: totalHoursSaved,
    estimatedSavings: totalHoursSaved * hourlyRate,
    efficiencyGain: 85 // Mock percentage for visual feedback
  };
}

export const MOCK_METRICS = calculateCockpitMetrics(24, 156);
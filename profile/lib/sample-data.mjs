/**
 * Deterministic sample data used only when profile/data/github.json is missing.
 * Any card rendered with this data displays a "Sample data" label.
 */
export function buildSampleGithubData(username) {
  const weeks = [];
  const totalWeeks = 52;
  const endDate = new Date('2026-12-15T00:00:00Z');
  const startDate = new Date(endDate);
  startDate.setUTCDate(startDate.getUTCDate() - (totalWeeks * 7 - 1));

  let totalContributions = 0;
  let seed = 42;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let w = 0; w < totalWeeks; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const dt = new Date(startDate);
      dt.setUTCDate(startDate.getUTCDate() + w * 7 + d);
      const iso = dt.toISOString().slice(0, 10);

      let count = 0;
      // Inject a clean 18-day streak around weeks 30-32 and an active recent 6-day streak
      const dayIndex = w * 7 + d;
      if (dayIndex >= 210 && dayIndex <= 227) {
        count = 3 + Math.floor(nextRand() * 6);
      } else if (dayIndex >= totalWeeks * 7 - 6) {
        count = 2 + Math.floor(nextRand() * 5);
      } else if (nextRand() > 0.42) {
        count = 1 + Math.floor(nextRand() * 7);
      }

      let level = 'NONE';
      if (count >= 7) level = 'FOURTH_QUARTILE';
      else if (count >= 5) level = 'THIRD_QUARTILE';
      else if (count >= 3) level = 'SECOND_QUARTILE';
      else if (count >= 1) level = 'FIRST_QUARTILE';

      totalContributions += count;
      days.push({
        date: iso,
        contributionCount: count,
        contributionLevel: level
      });
    }
    weeks.push({ contributionDays: days });
  }

  return {
    username,
    isSample: true,
    stats: {
      commits: 412,
      prs: 28,
      issues: 19,
      stars: 64,
      repos: 18,
      followers: 35
    },
    languages: [
      { name: 'Python', size: 580000 },
      { name: 'Jupyter Notebook', size: 190000 },
      { name: 'SQL', size: 110000 },
      { name: 'Java', size: 70000 },
      { name: 'HTML', size: 50000 }
    ],
    calendar: {
      totalContributions,
      weeks
    }
  };
}

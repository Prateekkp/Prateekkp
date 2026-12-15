import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_DIR = path.join(__dirname, 'data');
const OUT_PATH = path.join(DATA_DIR, 'github.json');

const GRAPHQL_ENDPOINT = 'https://api.github.com/graphql';

const USER_QUERY = `
query ($login: String!, $cursor: String) {
  user(login: $login) {
    followers {
      totalCount
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
    repositories(
      first: 100
      ownerAffiliations: OWNER
      isFork: false
      orderBy: { field: STARGAZERS, direction: DESC }
      after: $cursor
    ) {
      totalCount
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
  }
}
`;

async function graphqlRequest(token, query, variables) {
  const res = await fetch(GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'prateekkp-profile-cards'
    },
    body: JSON.stringify({ query, variables })
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body}`);
  }

  const json = await res.json();
  if (json.errors && json.errors.length > 0) {
    throw new Error(`GitHub GraphQL error: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log('No GITHUB_TOKEN found; skipping GitHub data fetch.');
    process.exit(0);
  }

  const configRaw = await fs.readFile(CONFIG_PATH, 'utf8');
  const config = JSON.parse(configRaw);
  const username = config.username;
  if (!username) {
    throw new Error('Missing "username" in profile/config.json');
  }

  let cursor = null;
  let hasNextPage = true;
  let userMeta = null;
  const allRepos = [];

  while (hasNextPage) {
    const data = await graphqlRequest(token, USER_QUERY, {
      login: username,
      cursor
    });

    const user = data?.user;
    if (!user) {
      throw new Error(`GitHub user "${username}" not found.`);
    }

    if (!userMeta) {
      userMeta = {
        followers: user.followers?.totalCount ?? 0,
        contributions: user.contributionsCollection,
        repoTotalCount: user.repositories?.totalCount ?? 0
      };
    }

    const repos = user.repositories;
    if (repos?.nodes) {
      allRepos.push(...repos.nodes);
    }
    hasNextPage = Boolean(repos?.pageInfo?.hasNextPage);
    cursor = repos?.pageInfo?.endCursor ?? null;
  }

  let stars = 0;
  const langMap = new Map();

  for (const repo of allRepos) {
    stars += repo.stargazerCount ?? 0;
    const edges = repo.languages?.edges ?? [];
    for (const edge of edges) {
      const name = edge?.node?.name;
      const size = edge?.size ?? 0;
      if (!name || size <= 0) continue;
      const prev = langMap.get(name) ?? { name, size: 0, color: edge.node.color || '#E1141A' };
      prev.size += size;
      langMap.set(name, prev);
    }
  }

  const languages = Array.from(langMap.values()).sort((a, b) => b.size - a.size);
  const cc = userMeta.contributions;

  const output = {
    username,
    fetchedAt: new Date().toISOString(),
    stats: {
      commits: (cc?.totalCommitContributions ?? 0) + (cc?.restrictedContributionsCount ?? 0),
      prs: cc?.totalPullRequestContributions ?? 0,
      issues: cc?.totalIssueContributions ?? 0,
      stars,
      repos: userMeta.repoTotalCount,
      followers: userMeta.followers
    },
    languages,
    calendar: cc?.contributionCalendar ?? { totalContributions: 0, weeks: [] }
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(OUT_PATH, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(`Saved GitHub data for ${username} to ${path.relative(ROOT_DIR, OUT_PATH)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

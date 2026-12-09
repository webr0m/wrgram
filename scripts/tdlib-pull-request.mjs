import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// Runs only on the scheduled default-branch workflow. Never overwrites an existing remote branch.
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' }).trim();
const lockPath = 'apps/mobile/android/tdlib/native-lock.json';
if (git('diff', '--name-only') !== lockPath) {
  if (git('diff', '--name-only')) throw new Error('Unexpected files changed during TDLib update');
  console.log('No new Android TDLib bundle; no PR needed.');
} else {
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  if (!/^[a-f0-9]{40}$/.test(lock.commit)) throw new Error('Invalid candidate commit');
  const branch = `automation/tdlib-${lock.commit.slice(0, 12)}`;
  gh('auth', 'setup-git');
  if (git('ls-remote', '--heads', 'origin', `refs/heads/${branch}`)) {
    console.log('Candidate already proposed; existing PR/branch left untouched.');
  } else {
    git('config', 'user.name', 'github-actions[bot]');
    git('config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com');
    git('switch', '-c', branch);
    git('add', '--', lockPath);
    git('commit', '-m', `deps: propose Android TDLib ${lock.tdlibCommit.slice(0, 12)}`);
    git('push', 'origin', `HEAD:refs/heads/${branch}`);
    console.log(gh('pr', 'create', '--draft', '--base', 'main', '--head', branch,
      '--title', `deps: Android TDLib ${lock.tdlibCommit.slice(0, 12)}`,
      '--body', `Candidate from TGX-Android/tdlib@${lock.commit}, official source tdlib/td@${lock.tdlibCommit}. Java and all four ABIs are pinned together with SHA-256. NDK/runtime unchanged. Review the source and API changes; passing CI and human approval are required. No automatic merge, version bump or deployment.`));
    // PRs made with GITHUB_TOKEN don't emit another pull_request workflow run.
    gh('workflow', 'run', 'validation.yml', '--ref', branch);
  }
}

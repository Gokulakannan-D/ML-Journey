/* Git + GitHub: the revision book.
   Words only. js/book.js draws them, on the page and as the PDF.
   A book is written once, when its skill is finished. Text in `backticks` is shown as code.
   Topic = [name, mark, meaning, commands, file]. file = { title, code } is optional. mark: core = asked in interviews, use = used at work, know = know the name. */
(function () {
  const J = window.J = window.J || {};
  J.books = J.books || {};

  J.books.git = {
    id: 'git',
    skill: 'git',
    no: 1,
    title: 'Git + GitHub',
    kicker: 'Revision book',
    line: 'Every command we practised, the comparison tables and the interview answers. Short enough to read in one sitting.',
    finished: '2026-12-25',
    file: 'git-github-revision-book',
    marks: ['git', 'github'],

    use: [
      'Forgot a command? Open its chapter. Commands sit in the dark boxes.',
      'Before an interview, read the Compare tables and the Asked in interviews boxes. Then read chapter 9.',
      'Hit an error? Every chapter has an If you see this table.',
      'To practise, do the Practice box without looking at the page above it.'
    ],
    note: 'This book writes `main` for the default branch. Older repos call the same branch `master`.',

    chapters: [
      {
        no: 1, title: 'Setup and identity',
        gist: 'Git must know who you are. GitHub must know you are allowed to push.',
        topics: [
          ['Git vs GitHub', 'core', 'Git is a tool on your laptop that saves versions of your files. GitHub is a website that keeps a copy of the repo online.', ''],
          ['Check the install', 'use', 'Shows that Git is installed, and which version.', 'git --version'],
          ['Name and email', 'core', 'Your signature. Git writes it on every commit you make.', 'git config --global user.name "Your Name"\ngit config --global user.email "you@mail.com"'],
          ['Global vs local', 'core', 'Global is for every repo on the laptop. Local is for one repo only. Local wins.', 'git config --local user.email "other@mail.com"\ngit config --list --show-origin'],
          ['Signature is not login', 'core', 'Signature says who wrote the commit. Login says who may push. A 403 on push means the wrong account is logged in.', ''],
          ['SSH key', 'use', 'A key pair that logs you in with no password. Add the .pub file on GitHub. Never share the private key.', 'ssh-keygen -t ed25519 -C "you@mail.com"\nssh -T git@github.com'],
          ['Default branch name', 'use', 'New repos then start with main.', 'git config --global init.defaultBranch main'],
          ['Help', 'know', 'Opens the manual of a command. -h gives the short form.', 'git help commit\ngit commit -h']
        ],
        compare: [
          { title: 'Git vs GitHub', head: ['', 'Git', 'GitHub'], rows: [['Where', 'your laptop', 'a website'], ['Job', 'save versions', 'share and back up'], ['Needs internet', 'no', 'yes']] },
          { title: 'Global vs local config', head: ['', 'Global', 'Local'], rows: [['Applies to', 'all repos on the laptop', 'this repo only'], ['Stored in', 'your user folder', 'the `.git` folder of the repo'], ['Wins when both are set', 'no', 'yes']] },
          { title: 'Signature vs login', head: ['', 'Signature', 'Login'], rows: [['Set by', '`git config`', 'Credential Manager or SSH key'], ['Decides', 'whose name is on the commit', 'who is allowed to push'], ['Wrong value gives', 'wrong name in the log', '403 error on push']] }
        ],
        errors: [
          ['403 or Permission denied on push', 'The wrong account is saved. Remove the github.com entry in Windows Credential Manager, push again, log in with the right account.'],
          ['Permission denied (publickey)', 'The SSH key is not added on GitHub. Test with `ssh -T git@github.com`.']
        ],
        practice: [
          'Find which file gives your name and email.',
          'Set a local email in one repo. Commit. Check the log shows it. Then unset it.',
          'Test the SSH login. It must answer "Hi" with your username.'
        ],
        ask: [
          ['What is the difference between Git and GitHub?', 'Git is the version control tool on my machine. GitHub is a website that hosts Git repos and adds pull requests, reviews and Actions.'],
          ['Global vs local config?', 'Global applies to every repo of the user. Local applies to one repo and wins over global.'],
          ['HTTPS vs SSH?', 'Both reach the same repo. HTTPS logs in with a saved account or token. SSH logs in with a key pair and does not ask again.']
        ]
      },

      {
        no: 2, title: 'Save work on your laptop',
        gist: 'Save a copy of the project at each good point, so you can see what changed and go back.',
        topics: [
          ['Start a repo', 'core', 'Turns a folder into a Git repo by making a hidden .git folder. That folder is the whole history. Run it once per project.', 'git init'],
          ['Three areas, four states', 'core', 'Working folder, then staging area, then repository. A file is untracked, modified, staged or committed.', ''],
          ['Check the state', 'core', 'Shows what is changed, staged or untracked. Run it before every add and every commit.', 'git status'],
          ['Stage', 'core', 'Puts changes in the staging area, ready for the next commit.', 'git add file.txt\ngit add .'],
          ['Commit', 'core', 'Saves a copy of everything staged, with a message. Each commit gets its own id.', 'git commit -m "Add data loader"'],
          ['History', 'core', 'The list of commits. Press q to leave.', 'git log --oneline\ngit log --oneline --graph --all'],
          ['See changes', 'core', 'diff shows changes not staged yet. --staged shows what goes into the next commit.', 'git diff\ngit diff --staged'],
          ['See one commit', 'use', 'Shows what one commit changed.', 'git show <id>'],
          ['.gitignore', 'core', 'A file that lists what Git must not track. It works only for files Git is not tracking yet.', '.gitignore'],
          ['Delete, rename, stop tracking', 'core', 'rm deletes the file. mv renames it. rm --cached stops tracking but keeps the file on disk.', 'git rm file.txt\ngit mv old.txt new.txt\ngit rm --cached file.txt'],
          ['Add and commit in one', 'use', 'Works only for files Git already tracks. A brand new file is skipped.', 'git commit -am "message"'],
          ['Good commit message', 'core', 'Short. Says what changed. One change per commit.', '']
        ],
        compare: [
          { title: 'log vs diff vs show', head: ['Command', 'Shows'], rows: [['`git log`', 'the list of commits'], ['`git diff`', 'changes you have not committed yet'], ['`git show <id>`', 'what one commit changed']] },
          { title: 'rm vs rm --cached vs mv', head: ['Command', 'File on laptop', 'Git tracking'], rows: [['`git rm file`', 'deleted', 'stopped'], ['`git rm --cached file`', 'stays', 'stopped'], ['`git mv old new`', 'stays, new name', 'continues']] }
        ],
        errors: [
          ['nothing to commit, working tree clean', 'Nothing changed since the last commit. Not an error.'],
          ['Changes not staged for commit', 'You changed a file but did not run `git add`.'],
          ['.gitignore does not work for one file', 'The file was committed before. Run `git rm --cached file`, then commit.'],
          ['LF will be replaced by CRLF', 'A line-ending note on Windows. Safe to ignore.']
        ],
        practice: [
          'Make a folder and start a repo.',
          'Create train.py, data.csv and secret.env. Hide the last two with .gitignore. Commit.',
          'Change train.py. Look at the change, stage it, look at the staged change, commit.',
          'Rename train.py with Git and commit. Show the last commit.'
        ],
        ask: [
          ['What are the file states in Git?', 'Untracked, modified, staged, committed.'],
          ['Why is there a staging area?', 'To choose exactly which changes go into the next commit, so each commit is one clear change.'],
          ['git rm vs git rm --cached?', 'git rm deletes the file from disk and from tracking. --cached only stops tracking. The file stays on disk.'],
          ['A file is in .gitignore but Git still tracks it. Why?', '.gitignore only works for untracked files. Run git rm --cached on it and commit.']
        ]
      },

      {
        no: 3, title: 'Send to GitHub',
        gist: 'Keep a backup online, share with a team, and show your work.',
        topics: [
          ['Create the repo on GitHub', 'core', 'On the website: New repository. If the folder already has commits, leave "Add a README" unticked.', ''],
          ['Link the folder to GitHub', 'core', 'Tells the local repo where the GitHub repo is. origin is only a nickname for the address.', 'git remote add origin <url>'],
          ['See the link', 'core', 'Shows the nickname and the address.', 'git remote -v'],
          ['Push', 'core', 'Sends your commits to GitHub. -u remembers the link, so next time git push is enough.', 'git push -u origin main'],
          ['Change or remove the link', 'use', 'Only the link on the laptop changes. The GitHub repo is not touched.', 'git remote set-url origin <new-url>\ngit remote remove origin'],
          ['Two kinds of address', 'core', 'Same repo, two ways to log in.', 'https://github.com/user/repo.git\ngit@github.com:user/repo.git'],
          ['Public repo, no secrets', 'core', 'Everyone can read a public repo. A pushed password stays in old commits, so change the password itself.', '']
        ],
        compare: [
          { title: 'remote add vs set-url vs remove', head: ['', 'remote add', 'set-url', 'remove'], rows: [['Link exists before', 'no', 'yes', 'yes'], ['Does', 'creates it', 'changes the address', 'deletes it'], ['Use for', 'the first link', 'fix the address', 'a clean restart']] },
          { title: 'HTTPS vs SSH', head: ['', 'HTTPS', 'SSH'], rows: [['Address starts with', '`https://github.com/`', '`git@github.com:`'], ['Login', 'saved account or token', 'key pair'], ['Common at', 'personal use', 'offices']] }
        ],
        errors: [
          ['src refspec main does not match any', 'The branch name is wrong, or there is no commit yet. Check with `git branch`.'],
          ['remote origin already exists', 'A link is already set. Use `git remote set-url origin <url>`.'],
          ['403 on push', 'Wrong account. See chapter 1.']
        ],
        practice: [
          'Create a new empty repo on GitHub.',
          'Link your folder to it and check the link.',
          'Push so that later a plain push is enough. Check the files on the website.',
          'Change the address to the SSH form. Make one more commit and push.'
        ],
        ask: [
          ['What is origin?', 'The default nickname for the remote repo address. It is not a special word. You can rename it.'],
          ['What does -u do in git push -u origin main?', 'It sets the upstream: it links local main to origin/main, so later git push and git pull need no extra words.']
        ]
      },

      {
        no: 4, title: 'Get work from GitHub',
        gist: 'Work from two places and receive what your teammates pushed.',
        topics: [
          ['Clone', 'core', 'Downloads the full repo with all history into a new folder. origin is set for you. No git init needed.', 'git clone <url>\ngit clone <url> my-folder'],
          ['Fetch', 'core', 'Downloads new commits into .git. Your branch and your files do not change.', 'git fetch'],
          ['What origin/main is', 'use', 'The laptop\'s note of where main is on GitHub. This log shows commits GitHub has and you do not.', 'git log main..origin/main --oneline'],
          ['Pull', 'core', 'fetch + merge. Downloads new commits and puts them into your branch and files.', 'git pull'],
          ['Pull with rebase', 'know', 'fetch + rebase. Your commits go on top in one straight line, with no merge commit.', 'git pull --rebase'],
          ['Never a repo inside a repo', 'core', 'Git warns "adding embedded git repository". Clone each repo into its own folder.', '']
        ],
        compare: [
          { title: 'fetch vs pull', head: ['', '`git fetch`', '`git pull`'], rows: [['Downloads new commits', 'yes', 'yes'], ['Changes my files', 'no', 'yes'], ['Can cause a conflict', 'no', 'yes'], ['Use for', 'checking what is new', 'getting it into my folder']] },
          { title: 'Two ways to begin', head: ['Situation', 'Do this'], rows: [['Folder with commits on the laptop, GitHub empty', '`git remote add`, then `git push`'], ['The repo is already on GitHub', '`git clone <url>`']] }
        ],
        errors: [
          ['refusing to merge unrelated histories', 'Both sides were started separately. Delete the folder and clone fresh.'],
          ['Your local changes would be overwritten by merge', 'Commit or stash your changes first, then pull.'],
          ['not a git repository', 'You are in the wrong folder. cd into the repo.']
        ],
        practice: [
          'Clone your repo into a second folder. That folder is your "teammate".',
          'In the teammate folder add a file, commit and push.',
          'In the first folder download the news without changing files. Check the file is not there yet.',
          'List the commits GitHub has and you do not. Then take them in.'
        ],
        ask: [
          ['What does git clone do?', 'It makes a new folder, downloads the whole history, sets origin, and checks out the default branch.'],
          ['What is origin/main?', 'A remote-tracking branch: the local record of where main was on GitHub at the last fetch.']
        ]
      },

      {
        no: 5, title: 'Branches',
        gist: 'Try a change on a separate line of work. main stays safe.',
        topics: [
          ['What a branch is', 'core', 'A name that points to a commit. Making one is cheap. It does not copy files.', ''],
          ['List, move, create', 'core', 'branch lists them (* marks where you are). switch moves you. switch -c creates and moves.', 'git branch\ngit switch name\ngit switch -c name'],
          ['The old command', 'use', 'The old way to do switch and switch -c. Still in many guides and teams.', 'git checkout name\ngit checkout -b name'],
          ['Commit on a branch', 'core', 'A commit goes only on the branch you are on. Other branches do not see it until you merge.', ''],
          ['Merge', 'core', 'Brings the commits of another branch into the branch you stand on.', 'git switch main\ngit merge feature/x'],
          ['Fast-forward vs merge commit', 'core', 'Fast-forward: main had nothing new, so its name just moves ahead. Merge commit: both sides had new commits, so Git adds one commit that joins them.', 'git merge --no-ff feature/x'],
          ['Merge conflict', 'core', 'Two branches changed the same line. Keep the right lines, delete the three marks, then add and commit. --abort cancels the merge.', 'git merge --abort'],
          ['Rejected push', 'core', 'GitHub has commits you do not have, so the push is refused. Pull first, then push.', 'git pull\ngit push'],
          ['HEAD and detached HEAD', 'core', 'HEAD = where you are now. Detached = you stand on an old commit, not on a branch. Go back with switch.', 'git checkout <id>\ngit switch main'],
          ['Delete a branch', 'core', '-d deletes only a merged branch. -D deletes anyway, and that work can be lost.', 'git branch -d name\ngit branch -D name'],
          ['main vs master', 'use', 'Two names for the default branch. New repos use main. -m renames a branch.', 'git branch -m master main']
        ],
        compare: [
          { title: 'Which command creates, which moves', head: ['Command', 'Creates a branch', 'Moves you'], rows: [['`git branch name`', 'yes', 'no'], ['`git switch name`', 'no', 'yes'], ['`git switch -c name`', 'yes', 'yes'], ['`git checkout -b name`', 'yes', 'yes, old form']] },
          { title: 'Fast-forward vs merge commit', head: ['', 'Fast-forward', 'Merge commit'], rows: [['main got new commits meanwhile', 'no', 'yes'], ['What Git does', 'moves main ahead', 'makes one extra commit to join both'], ['New commit made', 'no', 'yes'], ['History shape', 'one straight line', 'two lines that join'], ['Vim screen opens', 'no', 'yes']] },
          { title: 'What a merge gives you', head: ['What both branches changed', 'Result'], rows: [['Only one branch had new work', 'fast-forward'], ['Different files or different lines', 'merge commit'], ['The same line of the same file', 'conflict, you fix it']] },
          { title: 'Normal vs detached HEAD', head: ['', 'Normal', 'Detached HEAD'], rows: [['HEAD points to', 'a branch', 'a commit'], ['Use', 'normal work', 'look at old code'], ['New commits', 'saved on the branch', 'belong to no branch, easy to lose'], ['How you get there', '`git switch branch`', '`git checkout <id>`']] }
        ],
        errors: [
          ['cannot delete branch ... checked out', 'You are standing on that branch. Switch to another branch first.'],
          ['The branch is not fully merged', 'Merge it first. Use -D only if you do not need that work.'],
          ['A text editor (Vim) opens during a merge', 'It asks for the merge message. Press Esc, type `:wq`, press Enter.'],
          ['Your local changes would be overwritten by checkout', 'Commit or stash before you switch.']
        ],
        practice: [
          'Feature: new branch, add a file, commit, merge into main, delete the branch.',
          'Conflict: change the same line on two branches. Merge both. Fix the conflict.',
          'Behind: the teammate folder pushes first. Your push is rejected. Get in line and push.',
          'Detached HEAD: stand on an old commit, look at the files, come back.'
        ],
        ask: [
          ['What is a branch in Git?', 'A movable name that points to a commit. Creating one is cheap because it does not copy files.'],
          ['What is HEAD? What is detached HEAD?', 'HEAD points to the commit I am on, normally through a branch. Detached HEAD means HEAD points straight to a commit, so new commits there belong to no branch.'],
          ['git branch -d vs -D?', '-d refuses to delete a branch that is not merged. -D forces it.']
        ]
      },

      {
        no: 6, title: 'Team workflow',
        gist: 'How code enters a shared repo: branch, pull request, review, merge.',
        topics: [
          ['The flow in one line', 'core', 'Pull main, new branch, commit, push the branch, pull request, review, merge, delete the branch, pull main.', ''],
          ['Push a branch', 'core', 'Sends your branch to GitHub so others can see it.', 'git push -u origin feature/login'],
          ['Pull request (PR)', 'core', 'A request to merge your branch into main. Teammates review it and checks run first. GitLab calls it a merge request (MR).', ''],
          ['Review', 'core', 'A teammate reads the changes, comments and approves. To fix, commit and push on the same branch. The PR updates by itself.', ''],
          ['The 3 merge buttons', 'core', 'Merge commit keeps every commit and adds a join commit. Squash makes one single commit. Rebase copies the commits in a straight line.', ''],
          ['Delete the branch after merge', 'core', 'Removes the branch on GitHub and on your laptop.', 'git push origin --delete feature/login\ngit branch -d feature/login'],
          ['See remote branches', 'core', '-a lists laptop and GitHub branches. --prune clears the names of branches already deleted on GitHub.', 'git branch -a\ngit fetch --prune'],
          ['Update your branch with main', 'core', 'Brings the latest main into your branch, so the PR has no conflict.', 'git switch feature/login\ngit pull origin main'],
          ['Conflict in a PR', 'core', 'GitHub says "This branch has conflicts". Update your branch with main on the laptop, fix the conflict, push.', ''],
          ['Branch names', 'core', 'type/short-description. One PR is one piece of work.', 'feature/add-recall\nfix/wrong-threshold'],
          ['README', 'core', 'The front page of the repo: what it does, how to install, how to run, results.', 'README.md'],
          ['Fork vs clone', 'use', 'Fork = your own copy on GitHub of someone else\'s repo. Clone = a copy on your laptop. upstream = nickname for the original repo.', 'git remote add upstream <url>'],
          ['Protected branch and issues', 'know', 'Protected: nobody pushes to main directly, every change needs a PR. "Closes #12" in a PR closes that issue on merge.', '']
        ],
        compare: [
          { title: 'The 3 merge buttons on GitHub', head: ['Button', 'What lands on main'], rows: [['Create a merge commit', 'all your commits + 1 merge commit. Split and join.'], ['Squash and merge', 'all your commits become 1 commit. Straight line.'], ['Rebase and merge', 'your commits copied on top with new ids. Straight line, no merge commit.']] },
          { title: 'Clone vs fork', head: ['', 'Clone', 'Fork'], rows: [['Copies to', 'your laptop', 'your GitHub account'], ['Use when', 'you can push', 'you cannot push (open source)'], ['Done with', '`git clone <url>`', 'the Fork button on GitHub']] },
          { title: 'Branch names', head: ['Type', 'Use for', 'Example'], rows: [['`feature/`', 'new work', '`feature/add-recall`'], ['`fix/`', 'fixing a bug', '`fix/wrong-threshold`'], ['`docs/`', 'README or notes', '`docs/add-readme`'], ['`experiment/`', 'trying an idea', '`experiment/more-data`']] },
          { title: 'Commit messages', head: ['Bad', 'Good'], rows: [['update', 'Add recall score to report'], ['fixed', 'Fix threshold from 0.6 to 0.65'], ['changes done', 'Update README with run steps']] }
        ],
        errors: [
          ['has no upstream branch', 'First push of a new branch. Run `git push -u origin <branch>`.'],
          ['Push to main rejected: protected branch', 'Direct push is not allowed. Make a branch and open a PR.'],
          ['The PR shows commits that are not yours', 'The branch was made from the wrong place. Always start from an updated main.']
        ],
        practice: [
          'Story: add a "How to run" part to the README through a pull request.',
          'Teammate folder: pull main, make a branch, edit, commit, push the branch.',
          'On GitHub open the PR. Write one review comment that asks for a small change.',
          'Make the change and push. Watch the PR update. Squash and merge. Delete the branch.',
          'Both folders: pull main, clear old names, delete the local branch.'
        ],
        ask: [
          ['What is a pull request?', 'A request to merge one branch into another. Teammates review the changes and automatic checks run before the merge.'],
          ['Merge commit vs squash vs rebase merge?', 'Merge commit keeps every commit plus a join commit. Squash turns the PR into one commit. Rebase replays the commits on top with no join commit.'],
          ['Fork vs clone?', 'A fork is a copy on the server under my account. A clone is a local copy on my machine.'],
          ['What do you check in a code review?', 'Does it do the task, is it readable, are there tests, no secrets or data files, and is the PR small.']
        ]
      },

      {
        no: 7, title: 'Undo safely',
        gist: 'Know which undo is safe in which situation.',
        topics: [
          ['Throw away changes in a file', 'core', 'Puts the file back to the last commit. The changes are gone for good.', 'git restore file.txt'],
          ['Unstage a file', 'core', 'Undoes git add. The changes stay in the file.', 'git restore --staged file.txt'],
          ['Fix the last commit', 'core', 'Changes the last commit: its message, or adds a forgotten file. Only before push.', 'git commit --amend -m "new message"'],
          ['Reset', 'core', 'Removes the last commit. soft keeps the changes staged. mixed (the default) keeps them, not staged. hard deletes them.', 'git reset --soft HEAD~1\ngit reset HEAD~1\ngit reset --hard HEAD~1'],
          ['Revert', 'core', 'Adds a new commit that undoes an old one. History stays. Safe for pushed commits.', 'git revert <id>'],
          ['Stash', 'core', 'Puts half-done changes aside so you can switch branch, then brings them back.', 'git stash\ngit stash pop\ngit stash list'],
          ['Reflog', 'core', 'The diary of every place HEAD has been. Use it to get back a commit lost after reset --hard.', 'git reflog\ngit reset --hard <id>'],
          ['Clean', 'use', 'Deletes untracked files and folders. -n first shows what would go.', 'git clean -n\ngit clean -fd'],
          ['The golden rule', 'core', 'Never rewrite commits that are already pushed to a shared branch. A force push overwrites GitHub. Never on main.', 'git push --force-with-lease']
        ],
        compare: [
          { title: 'Which undo do I use?', head: ['What happened', 'Command'], rows: [['Changed a file, not staged, want the old version', '`git restore file.txt`'], ['Staged a file by mistake', '`git restore --staged file.txt`'], ['Last commit has a wrong message, not pushed', '`git commit --amend -m "new"`'], ['Last commit is wrong, not pushed, keep the work', '`git reset --soft HEAD~1`'], ['Last commit is wrong, not pushed, drop the work', '`git reset --hard HEAD~1`'], ['A bad commit is already pushed', '`git revert <id>`'], ['Must switch branch with half-done work', '`git stash`, later `git stash pop`'], ['Lost a commit after a reset', '`git reflog`, then `git reset --hard <id>`']] },
          { title: 'reset: soft vs mixed vs hard', head: ['Mode', 'The commit', 'Your changes'], rows: [['`--soft`', 'removed', 'kept, still staged'], ['`--mixed` (default)', 'removed', 'kept, not staged'], ['`--hard`', 'removed', 'deleted']] },
          { title: 'reset vs revert', head: ['', '`git reset`', '`git revert`'], rows: [['Does', 'removes commits', 'adds an undo commit'], ['History', 'erased', 'kept'], ['Use when', 'not pushed', 'pushed'], ['Safe for the team', 'no', 'yes']] }
        ],
        errors: [
          ['Conflict during revert', 'Fix it like a merge conflict, `git add`, then `git revert --continue`.'],
          ['Conflict after git stash pop', 'Fix the file. The stash is kept. Remove it with `git stash drop` when done.'],
          ['Push rejected after amend or reset', 'You rewrote a pushed commit. On a shared branch do not force. Pull, or use revert.']
        ],
        practice: [
          'Story: Arun\'s Weather App. Start a feature and leave it half done.',
          'An urgent fix comes. Hide your work, fix on main, push.',
          'The fix was wrong and is already pushed. Undo it the safe way.',
          'Back on the feature: bring your work back. Unstage one file. Fix a typo in a commit message.',
          'Undo a commit but keep the change staged. Then throw the change away.',
          'Delete a commit completely. Then bring it back.'
        ],
        ask: [
          ['soft vs mixed vs hard?', 'soft keeps the changes staged. mixed keeps them in the files, not staged. hard deletes them.'],
          ['Undo the last commit without losing the changes?', 'git reset --soft HEAD~1.'],
          ['What is git stash?', 'A shelf for unfinished changes, so the working folder is clean for another task. git stash pop brings them back.']
        ]
      },

      {
        no: 8, title: 'Advanced tools and Git in ML projects',
        gist: 'Part A: tools asked in interviews. Part B: the Git habits that are special to ML repos.',
        topics: [
          { part: 'Part A. Tools asked in interviews' },
          ['Rebase', 'core', 'Moves the commits of your branch on top of the latest main. They get new ids. History becomes one straight line.', 'git switch feature/x\ngit rebase main'],
          ['merge vs rebase', 'core', 'Merge keeps the true history and adds a join commit. Rebase rewrites your commits for a clean line. Never rebase commits that are already pushed.', ''],
          ['Squash commits', 'use', 'Opens the last 3 commits as a list. Change pick to squash to join them into one clean commit.', 'git rebase -i HEAD~3'],
          ['Cherry-pick', 'use', 'Copies one chosen commit onto your branch. The copy gets a new id.', 'git cherry-pick <id>'],
          ['Tag', 'use', 'A fixed name for one commit. Marks a release, like the code that trained model v1.0.', 'git tag -a v1.0 -m "first model release"\ngit push origin v1.0'],
          ['Who changed it, and when', 'use', 'blame shows who last changed each line. log -p shows the history of one file.', 'git blame file.py\ngit log -p file.py\ngit log --author="name"'],
          ['Bisect', 'know', 'Finds the commit that brought a bug, by testing halfway points.', 'git bisect start\ngit bisect bad\ngit bisect good <id>'],
          ['Branching models', 'use', 'A team\'s rule for how branches are used. GitHub Flow, Git Flow and trunk-based are the three names to know.', ''],
          { part: 'Part B. Git in ML projects' },
          ['What goes in an ML repo', 'core', 'In: code, configs, requirements.txt, README, tests, a tiny data sample. Out: datasets, model files, venv, secrets, caches, logs.', ''],
          ['ML .gitignore', 'core', 'Write it before the first commit.', '', { title: '.gitignore', code: '# data and models\ndata/\nmodels/\n*.csv\n*.pkl\n*.pt\n\n# python\nvenv/\n__pycache__/\n.ipynb_checkpoints/\n\n# secrets and local files\n.env\n*.log\nmlruns/' }],
          ['Secrets', 'core', '.env holds the real keys and is ignored. .env.example has the same names with empty values and is committed.', '.env\n.env.example'],
          ['requirements.txt', 'core', 'The exact library versions, so anyone can rebuild the same setup.', 'python -m venv venv\nvenv\\Scripts\\activate\npip freeze > requirements.txt\npip install -r requirements.txt'],
          ['Notebooks in Git', 'use', 'Notebook outputs make big, noisy diffs. Clear the outputs before a commit, or let nbstripout do it.', 'nbstripout --install'],
          ['Project layout', 'use', 'One standard folder shape for every project.', '', { title: 'folders', code: 'my-ml-project/\n  data/            ignored, keep a tiny sample\n  models/          ignored\n  notebooks/       experiments, outputs cleared\n  src/             real code: load, train, predict\n  tests/           pytest files\n  .gitignore\n  requirements.txt\n  README.md        what, install, run, results' }],
          ['Link code to a model', 'use', 'Prints the current commit id. Save it with every training run, so you know which code made which model.', 'git rev-parse HEAD'],
          ['GitHub Actions (CI)', 'use', 'A file that tells GitHub to run your tests on every push or PR. A red cross on the PR means they failed.', '', { title: '.github/workflows/tests.yml', code: 'name: tests\non: [push, pull_request]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-python@v5\n        with:\n          python-version: "3.11"\n      - run: pip install -r requirements.txt\n      - run: pytest' }],
          ['Git LFS', 'know', 'Keeps big files outside normal Git history and leaves a small pointer in the repo.', 'git lfs track "*.pt"'],
          ['DVC', 'know', 'Version control for data and models. The data goes to cloud storage. Git keeps a small .dvc pointer file.', 'dvc init\ndvc add data/train.csv\ndvc push'],
          ['pre-commit hooks', 'know', 'Small checks that run before every commit: format code, strip notebooks, block big files and secrets.', 'pre-commit install'],
          ['GitLab words', 'know', 'Same ideas, other names. Merge request = pull request. Pipeline = workflow run.', '.gitlab-ci.yml']
        ],
        compare: [
          { title: 'Merge vs rebase', head: ['', 'Merge', 'Rebase'], rows: [['Shape', 'split and join', 'straight line'], ['Extra commit', 'yes', 'no'], ['Commit ids', 'same', 'changed'], ['Safe after push', 'yes', 'no']] },
          { title: 'When to use which', head: ['Your commits are', 'Use'], rows: [['only on my laptop', 'rebase'], ['on GitHub (pushed)', 'merge'], ['going into main', 'PR + merge']] },
          { title: 'The 3 branching models', head: ['Model', 'How it works', 'Used by'], rows: [['GitHub Flow', '`main` + short feature branches + PR', 'most teams, simple'], ['Git Flow', '`main`, `develop`, `release`, `feature`, `hotfix`', 'big, planned releases'], ['Trunk-based', 'small changes to `main` every day, branches last hours', 'fast teams with strong CI']] },
          { title: 'Git Flow branches', head: ['Branch', 'What lives there'], rows: [['`main`', 'the code running for real users'], ['`develop`', 'all finished features, the team\'s daily base'], ['`feature/*`', 'one new feature'], ['`release/*`', 'a version being tested before it goes live'], ['`hotfix/*`', 'an urgent fix for production. It goes into main and develop.']] },
          { title: 'In Git, out of Git', head: ['Put in Git', 'Keep out of Git'], rows: [['Code (`.py`)', 'Big datasets'], ['Notebooks, cleaned', 'Trained models (`.pkl`, `.pt`)'], ['`requirements.txt`, configs', 'Secrets (`.env`, keys)'], ['`README.md`', '`venv/` folder'], ['A small data sample', 'Outputs, logs, `__pycache__/`']] },
          { title: '.gitignore patterns', head: ['Pattern', 'Means', 'Example'], rows: [['`name.txt`', 'that file', '`.env`'], ['`folder/`', 'the whole folder', '`venv/`'], ['`*.ext`', 'every file with this ending', '`*.pkl`'], ['`!name`', 'except this one, keep it', '`!sample.csv`']] },
          { title: 'Git LFS vs DVC', head: ['', 'Git LFS', 'DVC'], rows: [['Made for', 'any big file', 'ML data and models'], ['Storage', 'GitHub\'s LFS storage', 'your own cloud (S3, Azure)'], ['Extra', 'none', 'can also track ML pipelines']] },
          { title: 'GitHub words vs GitLab words', head: ['GitHub', 'GitLab', 'Means'], rows: [['Repository', 'Project', 'the repo'], ['Pull request (PR)', 'Merge request (MR)', 'ask to merge a branch'], ['`.github/workflows/x.yml`', '`.gitlab-ci.yml`', 'the CI file'], ['Workflow run', 'Pipeline', 'one CI run'], ['GitHub\'s computer', 'Runner', 'the machine that runs CI']] }
        ],
        errors: [
          ['Conflict during rebase', 'Fix the file, `git add`, then `git rebase --continue`. To cancel: `git rebase --abort`.'],
          ['File exceeds GitHub\'s file size limit of 100 MB', 'A big file was committed. Remove it from the commit, add it to .gitignore, keep it outside Git or use LFS or DVC.'],
          ['Red cross on the PR', 'The tests failed. Open the Actions tab, open the failed run, read the red step.']
        ],
        practice: [
          'On a branch make 3 small commits. Squash them into one.',
          'Add one commit on main. Put your branch on top of it. Merge.',
          'Make a commit on a side branch. Bring only that commit to main.',
          'Tag the result and push the tag. Find it on GitHub under Tags.',
          'Add the ML .gitignore and a requirements.txt. Commit.',
          'Add a workflow file. Push. Wait for the green tick in the Actions tab.'
        ],
        ask: [
          ['When must you not rebase?', 'On commits already pushed to a branch that other people use.'],
          ['Why not commit datasets and model files to Git?', 'They are large and binary. Git keeps every version for ever, the repo gets slow, GitHub blocks files over 100 MB, and the data may be private.'],
          ['How do you handle notebooks in Git?', 'Clear the outputs before a commit (nbstripout), and keep the real logic in .py files under src/.'],
          ['What is CI/CD?', 'CI: tests run automatically on every push or PR. CD: after the tests pass, the code or model is deployed automatically.']
        ]
      },

      {
        no: 9, title: 'Practice round and final test',
        gist: 'No new commands. Prove you can do the whole cycle alone, fix what breaks, and answer like in an interview.',
        blocks: [
          { h: 'What we practised in this skill' },
          { list: [
            'Two folders, one repo: a "teammate" folder for fetch, pull and a rejected push.',
            'A README change through a pull request, with a review comment and a squash merge.',
            'A fork of a practice repo on GitHub.',
            'Arun\'s Weather App: stash, revert, amend, reset and reflog in one story.',
            'Squash, cherry-pick, a release tag, and a first GitHub Actions run.',
            'crop-yield-predictor: the full cycle below, from an empty folder to tag v1.0.'
          ] },
          { h: 'Part 1. The full cycle' },
          { p: 'Project: crop-yield-predictor. One run, alone, from an empty folder to a tagged release.' },
          { steps: [
            ['Make the folder and start Git.', 'git init'],
            ['Write the ML .gitignore before the first commit.', '.gitignore'],
            ['Real keys go in .env (ignored). The names only go in .env.example.', '.env.example'],
            ['Make a venv and save the library list.', 'python -m venv venv\npip freeze > requirements.txt'],
            ['Make the layout: src/, tests/, notebooks/, README.md.', ''],
            ['First commit. Make the empty GitHub repo, link it, push.', 'git remote add origin <url>\ngit push -u origin main'],
            ['One branch for one feature. Small commits.', 'git switch -c feature/<name>'],
            ['Squash the small commits into one clean commit.', 'git rebase -i HEAD~3'],
            ['Push the branch. Open a PR. Squash and merge.', 'git push -u origin feature/<name>'],
            ['Pull main and delete the branch. After a squash merge -d can refuse, because main has one new commit and not yours. -D is safe here.', 'git switch main\ngit pull\ngit branch -D feature/<name>'],
            ['Tag the release and push the tag.', 'git tag -a v1.0 -m "first release"\ngit push origin v1.0'],
            ['Clear old branch names and read the graph.', 'git fetch --prune\ngit log --oneline --graph --all']
          ] },
          { h: 'Part 2. Break and fix' },
          { fix: { title: 'Problem 1. Merge conflict', broke: 'Two branches changed line 1 of README.md. The second merge stopped with CONFLICT.', fix: 'Open the file. Keep the right text. Delete the three marks. Then `git add README.md` and `git commit`.', learn: 'A conflict is not an error. Git only asks you to choose.' } },
          { fix: { title: 'Problem 2. Pushed a secret', broke: 'A file with an API key was committed and pushed.', fix: 'Rotate the key first. Then `git rm --cached src/config.py`, add the file to .gitignore, commit and push.', learn: 'The file is gone from main, but the old commit still shows the key. That is why rotating comes first.' } },
          { table: { title: 'A secret in a commit', head: ['When', 'What to do'], rows: [['Before push', 'Remove it with reset or amend. Nobody saw it.'], ['After push', 'Rotate the key, `git rm --cached`, add to .gitignore, commit, push.']] } },
          { fix: { title: 'Problem 3. Lost commit', broke: '`git reset --hard HEAD~1` threw away a good commit.', fix: '`git reflog`, copy the id from the line before the reset, then `git reset --hard <id>`.', learn: 'A commit can be found again for some weeks. Work that was never committed is gone.' } },
          { h: 'Part 3. Final test: 10 interview questions' },
          { p: 'The questions that come up most in Git interviews. Answer aloud with the book closed, then check.' },
          { qa: { q: 'What is the difference between git fetch and git pull?', a: [
            '`git fetch` downloads the new commits into `origin/main`. My branch and my files do not change, so I can look first with `git log main..origin/main`.',
            '`git pull` = fetch + merge. It puts the new commits into the branch I am on, so my files change and a conflict is possible. `git pull --rebase` = fetch + rebase.'
          ], one: 'fetch = download and look. pull = download and apply.' } },
          { qa: { q: 'Merge vs rebase: when do you use each, and what is the golden rule?', a: [
            'Merge joins another branch into mine. History stays as it happened and no ids change. If both sides have new commits, Git adds a merge commit with 2 parents.',
            'Rebase replays my commits on top of the latest commit of another branch. They get new ids and the history is one straight line.',
            'I merge finished work into main, and anything already pushed. I rebase my own branch that is not pushed yet, to update it with main.',
            'Golden rule: never rebase commits that are already pushed or shared. It changes their ids and breaks my teammates\' history.',
            'Rebase is not squash. Squash is `git rebase -i`, a special use of rebase.'
          ], one: 'merge = safe join. rebase = clean line, only before push.' } },
          { qa: { q: 'Reset vs revert? What do --soft, --mixed and --hard do?', a: [
            '`git reset` moves the branch back and removes commits from history. I use it only for commits that are not pushed.',
            '`git revert <id>` adds a new commit that undoes an old one. History stays, so it is safe for pushed commits.',
            '`--soft`: the commit is removed, the changes stay staged. `--mixed` (default): the changes stay in the files, not staged. `--hard`: the changes are deleted.'
          ], one: 'not pushed = reset. pushed = revert.' } },
          { qa: { q: 'You get a merge conflict. What causes it, and how do you fix it?', a: [
            'Cause: two branches changed the same line of the same file, so Git cannot choose. It shows up during merge, pull or rebase.',
            '1. `git status` shows the files in conflict.',
            '2. Open the file. Find `<<<<<<<` (mine), `=======`, `>>>>>>>` (theirs).',
            '3. Keep the right lines and delete the three marks.',
            '4. `git add <file>`, then `git commit`, then `git push`.',
            '`git merge --abort` cancels the merge and goes back.'
          ], one: 'same line, two versions: I choose, remove the marks, add, commit.' } },
          { qa: { q: 'What is a fast-forward merge? How is it different from a merge commit?', a: [
            'Fast-forward: main got no new commits after my branch was made. Git only moves the main pointer forward. No new commit, and the history stays a straight line.',
            'Merge commit: both main and my branch have new commits. Git makes a new commit with 2 parents that joins both sides.',
            'On GitHub, the "Create a merge commit" button always makes a merge commit.'
          ], one: 'fast-forward = move the pointer. merge commit = join two paths.' } },
          { qa: { q: 'You ran reset --hard by mistake and lost a commit. How do you get it back?', a: [
            '1. `git reflog` shows every move of HEAD, each with a commit id.',
            '2. Find the line just before the reset and copy its id.',
            '3. `git reset --hard <id>` brings the branch and the files back.',
            'Safer: `git branch rescue <id>` puts the lost commit on a new branch.',
            'Reflog is only on my laptop and keeps entries for some weeks. Changes that were never committed cannot come back.'
          ], one: 'reflog = HEAD\'s diary. Find the id, go back to it.' } },
          { qa: { q: 'A bug fix on one branch is needed on another branch now, without merging everything. What do you do?', a: [
            '1. Find the fix commit: `git log --oneline <other-branch>`.',
            '2. `git switch main`.',
            '3. `git cherry-pick <id>` copies only that commit on top, with a new id. Then push.',
            'A merge would bring all the commits of that branch, also unfinished work.',
            'On a conflict: fix, `git add`, `git cherry-pick --continue`. It is for urgent fixes, not a daily habit.'
          ], one: 'cherry-pick = copy one chosen commit to my branch.' } },
          { qa: { q: 'You pushed a file with an API key to GitHub. What do you do? Why is .gitignore alone not enough?', a: [
            '1. Rotate the key first: cancel the old one and make a new one. Once pushed, it is leaked.',
            '2. `git rm --cached <file>` stops tracking it. The file stays on my laptop.',
            '3. Add it to `.gitignore`, commit and push.',
            '4. Keep secrets in `.env` (ignored) and commit a `.env.example` with empty values.',
            '.gitignore alone does not fix it: it only works for untracked files, and the key is still in the old commits.',
            'Taking it out of history needs `git filter-repo` or BFG and a force push. That is senior or admin work.'
          ], one: 'rotate, untrack, ignore. History still remembers, so rotation is what protects you.' } },
          { qa: { q: 'How do you handle big datasets and model files in an ML project with Git?', a: [
            'They stay out of Git. GitHub blocks files over 100 MB, and every version stays in history for ever.',
            '1. Ignore them before the first commit: `data/`, `models/`, `*.csv`, `*.pkl`. Keep only a tiny sample file.',
            '2. Store them outside: cloud storage (S3, Azure Blob), DVC (data in my cloud, a small pointer file in Git), Git LFS, or the MLflow model registry for model versions.',
            '3. Link code and model by saving the commit id with each training run.'
          ], one: 'code in Git, data and models outside, joined by a pointer or the commit id.' } },
          { qa: { q: 'Explain your team workflow, from a new feature to the merge into main.', a: [
            '1. `git switch main`, `git pull`: start from the latest code.',
            '2. `git switch -c feature/<name>`: one branch per feature or bug.',
            '3. Small commits with clear messages.',
            '4. Before pushing: update with main and squash the messy commits.',
            '5. `git push -u origin feature/<name>`, then open a PR.',
            '6. Review + CI tests. Fix the comments on the same branch.',
            '7. Squash and merge into main. Delete the branch. Pull main. Tag releases.',
            'This is GitHub Flow. Git Flow adds develop, release and hotfix branches. Trunk-based means tiny changes to main every day.'
          ], one: 'branch, commit, PR + review + CI, merge, delete, pull.' } }
        ]
      }
    ],

    cheat: [
      ['Setup', ['git config --global user.name "Name"', 'git config --global user.email "mail"', 'git config --list --show-origin', 'ssh-keygen -t ed25519', 'ssh -T git@github.com']],
      ['Save', ['git init', 'git status', 'git add .', 'git commit -m "message"', 'git log --oneline', 'git diff', 'git diff --staged', 'git show <id>']],
      ['Files', ['git rm file', 'git mv old new', 'git rm --cached file']],
      ['Send to GitHub', ['git remote add origin <url>', 'git remote -v', 'git remote set-url origin <url>', 'git push -u origin main', 'git push']],
      ['Get from GitHub', ['git clone <url>', 'git fetch', 'git pull', 'git log main..origin/main']],
      ['Branch', ['git branch', 'git switch name', 'git switch -c name', 'git merge name', 'git merge --abort', 'git branch -d name', 'git branch -m old new']],
      ['Team', ['git push -u origin branch', 'git pull origin main', 'git push origin --delete branch', 'git branch -a', 'git fetch --prune']],
      ['Undo', ['git restore file', 'git restore --staged file', 'git commit --amend', 'git reset --soft HEAD~1', 'git reset --hard HEAD~1', 'git revert <id>', 'git stash', 'git stash pop', 'git reflog']],
      ['Advanced', ['git rebase main', 'git rebase -i HEAD~3', 'git cherry-pick <id>', 'git tag -a v1.0 -m "message"', 'git push origin v1.0', 'git blame file']]
    ],
    stuck: [
      ['A log or diff screen will not close', 'Press q.'],
      ['Vim opened for a message', 'Press Esc, type :wq, press Enter.']
    ],
    credits: 'Personal study notes. Git logo by Jason Long, licensed CC BY 3.0. GitHub and its mark are trademarks of GitHub, Inc. Not affiliated with either.'
  };
})();

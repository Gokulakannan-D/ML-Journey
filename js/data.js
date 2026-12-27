/* The plan itself: skills, topics, time caps, cards, rules.
   Progress is NOT stored here. It lives in the page's database (see store.js). */
window.J = window.J || {};

J.data = {
  start: '2026-11-17',      // first day of the journey
  target: '2027-05-31',     // interview-ready by this date
  goal: 'ML Engineer',

  /* cap = planned days for the skill. track 'side' = runs beside the main path. */
  skills: [
    { id: 'git', n: 1, name: 'Git + GitHub', short: 'Git', track: 'main', cap: 5, fixedStart: '2026-11-17',
      why: 'Save versions of code, work in a team, pull requests.',
      topics: ['Setup and identity', 'Save work on your laptop', 'Send to GitHub', 'Get work from GitHub', 'Branches', 'Team workflow', 'Undo safely', 'Advanced tools and Git in ML projects', 'Practice round and final test'] },
    { id: 'python', n: 2, name: 'Python', short: 'Python', track: 'main', cap: 32, fixedStart: '2026-12-27', core: true,
      why: 'Core language, OOP, files, venv, clean code, pytest. 32 study days, 6:00 to 9:30.',
      /* one topic to tick per chapter; the day-by-day plan is in chapters below */
      topics: ['Basics: variables, types, input, operators', 'If and loops', 'Strings', 'Lists and tuples', 'Dicts, sets and collections', 'Functions', 'Pythonic tools: comprehensions, lambda, zip', 'Errors and files', 'OOP: classes and objects', 'Advanced: generators, decorators, context managers', 'Real projects: modules, venv, logging, APIs', 'Clean code and pytest', 'Under the hood', 'Coding round, project and final test'],
      /* chapter n matches topic n. d = study day number in the plan. */
      chapters: [
        { n: 1, name: 'Basics', days: [
          { d: 1, topics: ['Setup: folder, VS Code, first file', 'print', 'Variables', 'Types: int, float, str, bool, None', 'type()', 'Comments'] },
          { d: 2, topics: ['input()', 'Type conversion', 'Operators: + - * / // % **', 'Comparison', 'and, or, not', 'f-strings'] }] },
        { n: 2, name: 'If and loops', days: [
          { d: 3, topics: ['if / elif / else', 'Nested if', 'Truthy and falsy values'] },
          { d: 4, topics: ['for', 'range', 'while', 'break', 'continue', 'Loop else'] }] },
        { n: 3, name: 'Strings', days: [
          { d: 5, topics: ['Index', 'Slicing', 'Strings cannot change', 'String methods: upper, strip, split, join, replace, find'] },
          { d: 6, topics: ['Formatting', 'Escape characters', 'Looping over text', 'Classic problems: palindrome, vowels'] }] },
        { n: 4, name: 'Lists', days: [
          { d: 7, topics: ['Create, index, slice', 'append, extend, insert', 'remove, pop', 'sort vs sorted'] },
          { d: 8, topics: ['Tuples', 'Unpacking', 'Mutable vs immutable', 'Shallow vs deep copy', 'Two names for one list'] }] },
        { n: 5, name: 'Dicts and sets', days: [
          { d: 9, topics: ['dict: get, items, update', 'Loop over a dict', 'Nested dict', 'set', 'Set operations'] },
          { d: 10, topics: ['Counter', 'defaultdict', 'deque', 'Big-O basics: list vs set lookup'] }] },
        { n: 6, name: 'Functions', days: [
          { d: 11, topics: ['def', 'Parameters', 'return', 'Default values', '*args', '**kwargs'] },
          { d: 12, topics: ['Scope (LEGB)', 'global / nonlocal', 'Mutable default trap', 'Recursion basics'] }] },
        { n: 7, name: 'Pythonic tools', days: [
          { d: 13, topics: ['List comprehensions', 'Dict and set comprehensions', 'lambda', 'Sort with key'] },
          { d: 14, topics: ['map', 'filter', 'reduce', 'zip', 'enumerate', 'any / all'] }] },
        { n: 8, name: 'Errors and files', days: [
          { d: 15, topics: ['try / except', 'else / finally', 'raise', 'Own exception class'] },
          { d: 16, topics: ['Files with with', 'CSV', 'JSON', 'pathlib'] }] },
        { n: 9, name: 'OOP', days: [
          { d: 17, topics: ['class and object', '__init__ and self', 'Attributes', 'Methods'] },
          { d: 18, topics: ['Inheritance', 'super()', 'Overriding', 'Hiding data (encapsulation)'] },
          { d: 19, topics: ['classmethod', 'staticmethod', 'property', 'Dunder methods: __str__, __repr__, __len__, __eq__'] },
          { d: 20, topics: ['dataclass', 'Small Model class with fit() and predict()'] }] },
        { n: 10, name: 'Advanced', days: [
          { d: 21, topics: ['Iterators: iter, next', 'Generators', 'yield'] },
          { d: 22, topics: ['Closures', 'Decorators'] },
          { d: 23, topics: ['Context managers', 'lru_cache'] }] },
        { n: 11, name: 'Real projects', days: [
          { d: 24, topics: ['Modules and imports', 'if __name__ == "__main__"', 'venv', 'python -m pip', 'requirements.txt'] },
          { d: 25, topics: ['logging', 'datetime', 'Environment variables'] },
          { d: 26, topics: ['Calling an API (requests)', 'VS Code debugger'] }] },
        { n: 12, name: 'Clean code', days: [
          { d: 27, topics: ['PEP 8', 'Naming', 'Type hints', 'Docstrings'] },
          { d: 28, topics: ['pytest: first tests', 'assert', 'Fixtures basics'] }] },
        { n: 13, name: 'Under the hood', days: [
          { d: 29, topics: ['Everything is an object', 'is vs ==', 'References', 'Garbage collection', 'GIL', 'Revision'] }] },
        { n: 14, name: 'Coding round and final', days: [
          { d: 30, topics: ['Mock interview: timed problems', 'Spoken answers'] },
          { d: 31, topics: ['Small project: CLI app with classes, files, JSON, logging, tests'] },
          { d: 32, topics: ['Final test', 'Push to GitHub', 'Python book'] }] }
      ] },
    { id: 'sql', n: 3, name: 'SQL', short: 'SQL', track: 'main', cap: 7, core: true,
      why: 'Query data the way every ML team does.',
      topics: ['SELECT and WHERE', 'ORDER BY and LIMIT', 'GROUP BY and HAVING', 'JOINs', 'Subqueries and CTEs', 'Window functions'] },
    { id: 'pandas', n: 4, name: 'NumPy, Pandas and plots', short: 'Pandas', track: 'main', cap: 14, core: true,
      why: 'Clean and explore data.',
      topics: ['NumPy arrays', 'Pandas DataFrame basics', 'Cleaning missing data', 'groupby and merge', 'Matplotlib and Seaborn plots', 'EDA on one dataset'] },
    { id: 'math', n: 5, name: 'Math and statistics', short: 'Maths', track: 'side', beside: ['python', 'ml'], core: true,
      why: 'Intuition only. 20 minutes a day, beside steps 2 to 6.',
      topics: ['Vectors and matrices', 'Derivative and gradient', 'Probability', 'Distributions', 'Mean, variance, standard deviation', 'Hypothesis test idea'] },
    { id: 'ml', n: 6, name: 'Classical ML (scikit-learn)', short: 'Classical ML', track: 'main', cap: 35, core: true,
      why: 'Train, test and tune models.',
      topics: ['ML workflow and train/test split', 'Linear regression', 'Logistic regression', 'Decision trees and random forest', 'XGBoost and LightGBM', 'SVM, KNN, naive Bayes', 'Clustering: K-Means, DBSCAN', 'PCA', 'Feature engineering', 'Cross-validation and tuning', 'Metrics: precision, recall, F1, ROC-AUC, RMSE, MAE', 'Explainability idea (SHAP)'] },
    { id: 'serve', n: 7, name: 'Serve a model', short: 'Serving', track: 'main', cap: 7,
      why: 'Put a model behind an API.',
      topics: ['Save a model: pickle and joblib', 'REST API with FastAPI', 'Docker', 'Linux and shell basics'] },
    { id: 'mlops', n: 8, name: 'MLOps basics', short: 'MLOps', track: 'main', cap: 7,
      why: 'Track, register and test models.',
      topics: ['MLflow run tracking', 'MLflow model registry', 'CI/CD idea with GitHub Actions', 'Monitoring and drift idea'] },
    { id: 'dl', n: 9, name: 'Deep learning (PyTorch)', short: 'Deep learning', track: 'main', cap: 21,
      why: 'Neural nets and ready models.',
      topics: ['Neural network basics', 'PyTorch training loop', 'CNN', 'Transformers idea', 'Hugging Face pretrained models'] },
    { id: 'genai', n: 10, name: 'GenAI basics', short: 'GenAI', track: 'main', cap: 14,
      why: 'LLM apps and RAG.',
      topics: ['Call an LLM API', 'Embeddings', 'Vector database', 'RAG pipeline', 'LangChain', 'One agent demo with function calling'] },
    { id: 'cloud', n: 11, name: 'Cloud basics (Azure)', short: 'Cloud', track: 'main', cap: 4,
      why: 'One cloud, one deployed app.',
      topics: ['Storage', 'Virtual machine', 'Managed ML service idea', 'Deploy one app'] },
    { id: 'databricks', n: 12, name: 'Databricks + PySpark', short: 'Databricks', track: 'main', cap: 3,
      why: 'Your edge from office work.',
      topics: ['PySpark DataFrames', 'Delta tables', 'Jobs', 'MLflow inside Databricks'] },
    { id: 'projects', n: 13, name: 'Projects on GitHub', short: 'Projects', track: 'side', beside: ['pandas', 'databricks'],
      why: 'One project per block, each with a README. Built along the way.',
      topics: ['Python tool', 'Regression project', 'Classification or anomaly project', 'Deployed API', 'RAG chatbot'] },
    { id: 'interview', n: 14, name: 'Interview prep + resume', short: 'Interview', track: 'main', cap: 21,
      why: 'Get calls and clear rounds.',
      topics: ['40 ML concept questions', 'Python coding round practice', 'Office Databricks work told as an ML story', 'Each project explained in 2 minutes', 'Resume and LinkedIn', 'Apply'] }
  ],

  later: [
    { title: 'Good to have', note: 'Pick these up after the 14 main skills.', items: [
      ['NLP deeper', 'Text cleaning, fine-tune for classification and NER, prompts'],
      ['Computer vision basics', 'CNN image classifier, transfer learning, OCR idea'],
      ['Time series + recommenders', 'Lag features, simple forecasting, collaborative filtering idea'],
      ['Agents', 'Function calling, LangGraph, MCP idea, evaluating LLM answers'],
      ['Testing + code quality', 'pytest for ML code, data validation, packaging'],
      ['Data engineering basics', 'ETL idea, Parquet, Delta Lake, Airflow idea'],
      ['Kubernetes + Terraform', 'Read a Dockerfile and a K8s yaml'],
      ['Monitoring tools', 'Prometheus and Grafana idea, logging'],
      ['DSA basics', 'Lists, dicts, strings, sorting, recursion for coding rounds']
    ] },
    { title: 'Only if a job needs it', note: 'Do not start these on your own.', items: [
      ['LLM fine-tuning', 'LoRA, QLoRA, quantisation, vLLM serving'],
      ['Reinforcement learning', ''],
      ['Knowledge graphs', ''],
      ['Kafka, Redis, feature store', ''],
      ['Scala, Java or C++', ''],
      ['Databricks certifications', ''],
      ['A/B testing, causal inference', '']
    ] }
  ],

  focus: [
    { id: 'task', short: 'Task', name: 'One task per morning', hint: 'Write it the night before.' },
    { id: 'phone', short: 'Phone', name: 'Phone in another room', hint: 'While you study, and all night.' },
    { id: 'breaks', short: 'Breaks', name: 'Breaks without screens', hint: 'Walk, water, stretch.' }
  ],

  rules: [
    ['Learn it, practise once, move on.', 'Enough to use is enough.'],
    ['Go deep only on the interview core.', 'Python, Pandas, SQL, ML models and statistics.'],
    ['Every skill has a time cap.', 'When the cap ends, we move.'],
    ['A hard core topic can take extra days.', 'Never rush real understanding for the date.'],
    ['Every morning, 6:00 to 9:30.', 'On a bad day, 15 minutes still counts.'],
    ['One topic per message.', 'Warm-up questions first, new topic after.'],
    ['Going too deep gets a depth warning.', 'One line, then we move on.'],
    ['Each skill ends with a final test.', 'One interview question at a time.']
  ],

  decks: [
    { id: 'git', skill: 'git', name: 'Git + GitHub', cards: [
      { id: 'git-q1', q: 'What is the difference between git fetch and git pull?',
        a: ['fetch downloads new commits into origin/main. My branch and my files do not change.', 'I can look first with: git log main..origin/main', 'pull = fetch + merge. My files change, and a conflict can happen.', 'pull --rebase = fetch + rebase. My commits go on top of the new ones.'],
        line: 'fetch = download and look. pull = download and apply.' },
      { id: 'git-q2', q: 'Merge vs rebase: what is the difference, and when do you use each?',
        a: ['Merge joins another branch into mine. It is a fast-forward if my branch did not move, else a merge commit with 2 parents. Commit ids stay the same.', 'Rebase replays my commits on top of the latest commit. They get new ids and history becomes one straight line.', 'Use merge for finished or pushed work.', 'Use rebase for my own branch that is not pushed yet, before a pull request.', 'Golden rule: never rebase commits that are pushed and shared.', 'Squash is a different thing. rebase -i can squash.'],
        line: 'Merge keeps history as it happened. Rebase rewrites it into one line.' },
      { id: 'git-q3', q: 'What is the difference between git reset and git revert?',
        a: ['reset moves the branch back (HEAD~N). The later commits are removed.', '--soft keeps the changes staged. --mixed keeps them unstaged. --hard deletes them.', 'Use reset only before push.', 'revert adds one new commit that undoes one chosen commit. History stays.', 'revert is safe after push.'],
        line: 'reset = go back and remove. revert = undo with a new commit.' },
      { id: 'git-q4', q: 'What is a merge conflict, and how do you fix it?',
        a: ['Cause: the same line of the same file was changed on two branches.', 'It shows up during merge, pull or rebase.', 'Fix: git status, open the file, find the markers <<<<<<< ======= >>>>>>>, keep the right version and delete the markers.', 'Then: git add, git commit, push.', 'To cancel: git merge --abort.', 'To avoid: pull often and keep branches small.'],
        line: 'Fix the file, add, commit. Do not run merge again.' },
      { id: 'git-q5', q: 'Fast-forward merge vs merge commit: what is the difference?',
        a: ['Fast-forward: main had no new commits, so its pointer just moves forward. Straight line, no new commit.', 'Merge commit: both sides changed, so Git makes a new commit with 2 parents.', 'On GitHub, "Create a merge commit" always makes one.'],
        line: 'No new work on main = fast-forward. Work on both sides = merge commit.' },
      { id: 'git-q6', q: 'You ran git reset --hard and lost a commit. How do you get it back?',
        a: ['git reflog shows every place HEAD has been.', 'Find the line just before the reset and copy its id.', 'git reset --hard <id>  (or: git branch rescue <id>)', 'reflog is local only and keeps about 90 days.', 'It can also bring back a deleted branch.'],
        line: 'reflog remembers. Find the id, reset to it.' },
      { id: 'git-q7', q: 'How do you take one bug-fix commit to another branch?',
        a: ['git cherry-pick <id> copies that one commit onto my current branch.', 'The copy gets a new id.', 'If there is a conflict: fix it, git add, then git cherry-pick --continue.', 'Good for urgent hotfixes.'],
        line: 'cherry-pick = copy one commit, not the whole branch.' },
      { id: 'git-q8', q: 'You pushed an API key to GitHub by mistake. What do you do?',
        a: ['First rotate the key: cancel the old one and make a new one.', 'git rm --cached <file> to stop tracking the file.', 'Add the file to .gitignore, then commit and push.', 'Keep secrets in .env and share a .env.example with empty values.', '.gitignore alone does not work: the file is already tracked, and the key is still in old commits.', 'To clean old history: git filter-repo or BFG.', 'Prevent it: ignore before the first commit, pre-commit hooks, secret scanning.'],
        line: 'Rotate first. Then untrack, ignore, commit.' },
      { id: 'git-q9', q: 'How do you handle big data files and model files in a Git project?',
        a: ['Never put them in Git: the repo gets slow and GitHub blocks files over 100 MB.', 'Ignore them before the first commit (*.csv, *.pkl).', 'Store them in cloud storage: S3, Azure Blob or DBFS.', 'DVC or Git LFS keep a small pointer file in Git. The real file lives outside.', 'The MLflow registry keeps model versions with metrics and the commit id.', 'A teammate follows the pointer to get the file.'],
        line: 'Code in Git. Data and models outside, with a pointer.' },
      { id: 'git-q10', q: 'Which branching workflow does your team follow? Explain it.',
        a: ['GitHub Flow: switch to main and pull, make a branch feature/<name>, small commits, pull --rebase origin main, push -u, open a pull request, review and CI, squash and merge, delete the branch and pull.', 'Tag releases, for example v1.0.', 'Git Flow: develop, release and hotfix branches. A release goes to main with a tag, then back to develop.', 'Trunk-based: very short branches (hours to a day) and feature flags.'],
        line: 'GitHub Flow: branch, pull request, review, merge, delete.' }
    ] }
  ],

  badges: [
    { id: 'first', name: 'First step', hint: 'Tick your first topic', kind: 'topics', need: 1 },
    { id: 'skill1', name: 'First skill', hint: 'Finish one whole skill', kind: 'skills', need: 1 },
    { id: 'd10', name: '10 mornings', hint: 'Study on 10 days', kind: 'days', need: 10 },
    { id: 's3', name: '3 in a row', hint: 'Study 3 days in a row', kind: 'streak', need: 3 },
    { id: 'q25', name: 'Quarter way', hint: 'Finish 25% of all topics', kind: 'pct', need: 25 },
    { id: 'd25', name: '25 mornings', hint: 'Study on 25 days', kind: 'days', need: 25 },
    { id: 's7', name: 'Full week', hint: 'Study 7 days in a row', kind: 'streak', need: 7 },
    { id: 'c10', name: 'Card sharp', hint: 'Know 10 cards well', kind: 'cards', need: 10 },
    { id: 'q50', name: 'Halfway', hint: 'Finish 50% of all topics', kind: 'pct', need: 50 },
    { id: 'd50', name: '50 mornings', hint: 'Study on 50 days', kind: 'days', need: 50 },
    { id: 'skill7', name: 'Seven skills', hint: 'Finish 7 skills', kind: 'skills', need: 7 },
    { id: 'all', name: 'Job-ready', hint: 'Finish all 14 skills', kind: 'skills', need: 14 }
  ]
};

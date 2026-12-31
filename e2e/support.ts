import type { Page } from '@playwright/test';

/** Made-up data in the shapes of study-track-api, so a broken page is not hidden by empty lists. */
const AT = '2026-01-15T10:00:00Z';
const counts = {
  subtopicCount: 1,
  completedSubtopicCount: 0,
  itemCount: 1,
  doneItemCount: 0,
  learningItemCount: 1,
  percentDone: 0,
};
const topic = { id: 1, name: 'Sample topic', sortOrder: 0, archived: false, ...counts, createdAt: AT, updatedAt: AT };
const subtopicNode = {
  id: 1,
  name: 'Sample subtopic',
  sortOrder: 0,
  itemCount: 1,
  totalItemCount: 1,
  doneCount: 0,
  totalDoneCount: 0,
  percentDone: 0,
  completed: false,
  allItemsDone: false,
  difficultyCounts: { easy: 1, easyDone: 0, medium: 0, mediumDone: 0, hard: 0, hardDone: 0 },
  children: [],
};
const progress = { status: 'LEARNING', bookmarked: true, reviewCount: 1, studySeconds: 3900 };
const question = { id: 1, subtopicId: 1, itemType: 'QUESTION', title: 'What is a sample?', difficulty: 'EASY' };
const item = {
  ...question,
  topicId: 1,
  questionHtml: '<p>What is a sample?</p>',
  answerHtml: '<p>An example.</p>',
  source: 'MANUAL',
  tags: ['sample'],
  sortOrder: 0,
  progress,
  createdAt: AT,
  updatedAt: AT,
};
const summary = { ...question, tags: [], sortOrder: 0, hasAnswer: true, status: 'LEARNING', bookmarked: true, updatedAt: AT };
const where = { topicId: 1, topicName: 'Sample topic', subtopicId: 1, subtopicName: 'Sample subtopic' };
const page = (items: unknown[]) => ({ items, page: 0, size: 20, totalItems: items.length, totalPages: 1 });
const attempt = {
  id: 1,
  topicId: 1,
  topicName: 'Sample topic',
  startedAt: AT,
  scorePercent: 0,
  questions: [{ itemId: 1, title: 'What is a sample?', difficulty: 'EASY', subtopicName: 'Sample subtopic' }],
};

/** One section of every kind. */
const noParts = { text: '', items: [], headers: [], rows: [], language: '', code: '', arrows: [] };
const lesson = {
  topicId: 1,
  subtopicId: 1,
  provider: 'GROQ',
  model: 'sample-model',
  updatedAt: AT,
  content: {
    sections: [
      { ...noParts, title: 'In short', kind: 'TEXT', text: 'A sample stands for the rest.' },
      { ...noParts, title: 'Remember', kind: 'LIST', items: ['One', 'Two'] },
      { ...noParts, title: 'In order', kind: 'STEPS', items: ['First', 'Then'] },
      { ...noParts, title: 'Sample or whole', kind: 'TABLE', headers: ['Aspect', 'Sample', 'Whole'], rows: [['Size', 'Small', 'Large']] },
      { ...noParts, title: 'In code', kind: 'CODE', language: 'java', code: 'int sample = 1;' },
      {
        ...noParts,
        title: 'The flow',
        kind: 'DIAGRAM',
        arrows: [
          { from: 'Whole', to: 'Sample', label: 'pick' },
          { from: 'Sample', to: 'Result', label: '' },
          { from: 'Result', to: 'Whole', label: 'tells about' },
        ],
      },
    ],
  },
};

/** A one-line Word file. */
const SAMPLE_DOCX =
  'UEsDBBQAAAAIAAFrmV3mdcR+0gAAAIsBAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbH2QvVLDMAzHX8XnlasVGBh6SToAKzD0BXSOkvjw11luad++Sls6cIVR+n/8ZLebQ/BqT4Vdip1+NI3e9O32mImVKJE7Pdea1wBsZwrIJmWKooypBKwylgky2i+cCJ6a5hlsipViXdWlQ/ftK42481W9HWR9oRTyrNXLxbiwOo05e2exig77OPyirK4EI8mzh2eX+UEMGu4SFuVvwDX3Ic8ubiD1iaW+YxAXfKcywJDsLkjS/F9z5840js7SLb+05ZIsMbs4BW9uSkAXf+6H83f3J1BLAwQUAAAACAABa5ldXzOVUpUAAAAHAQAACwAAAF9yZWxzLy5yZWxzjc87DsIwDAbgq0Q+QJ0yMKCmXVi6Ii4QJW5T0TzkhNftycBAEQOjf//6LHfDw6/iRpyXGBS0jYSh70606lKD7JaURW2ErMCVkg6I2TjyOjcxUaibKbLXpY48Y9LmomfCnZR75E8DtqYYrQIebQvi/Ez0jx2naTF0jObqKZQfJ74aVdY8U1Fwj2zRvuOmsoB9h5sX+xdQSwMEFAAAAAgAAWuZXUs5HqaHAAAAtAAAABEAAAB3b3JkL2RvY3VtZW50LnhtbEXOwQ6DMAgG4Fdpep+4HXYwWp9gD9FZpiYWGorTvf2sO+zyEfgDoe33uJg3Sp6ZOnutatu7dmsCD2tEUnPElJuts5NqagDyMGH0ueKEdGQvluj1aGWEjSUk4QFznmmMC9zq+g7Rz2TLySeHT6mpIAV1Dx/wsiajuGvVQhkV5TSd/tbg/5L7AlBLAQIUAxQAAAAIAAFrmV3mdcR+0gAAAIsBAAATAAAAAAAAAAAAAACAAQAAAABbQ29udGVudF9UeXBlc10ueG1sUEsBAhQDFAAAAAgAAWuZXV8zlVKVAAAABwEAAAsAAAAAAAAAAAAAAIABAwEAAF9yZWxzLy5yZWxzUEsBAhQDFAAAAAgAAWuZXUs5HqaHAAAAtAAAABEAAAAAAAAAAAAAAIABwQEAAHdvcmQvZG9jdW1lbnQueG1sUEsFBgAAAAADAAMAuQAAAHcCAAAAAA==';

/** Path (without the query) to the answer of a GET. The first match wins. */
const READS: [RegExp, unknown][] = [
  [/\/users\/me$/, { id: 1, displayName: 'Tester', admin: true }],
  [/\/api\/v1\/notes$/, [{ id: 1, kind: 'NOTE', title: 'Sample note', body: 'Made-up text.', done: false, createdAt: AT, updatedAt: AT }]],
  [
    /\/documents$/,
    [
      {
        id: 1,
        fileName: 'sample-notes.docx',
        fileType: 'DOCX',
        sizeBytes: 2048,
        storedBytes: 2048,
        uploadedAt: AT,
        topics: [{ name: 'Sample topic', roles: ['Sample track'] }],
        arranged: true,
        groupRole: 'Sample track',
        groupTopic: 'Sample topic',
      },
    ],
  ],
  [/\/documents\/1$/, { id: 1, fileName: 'sample-notes.docx', fileType: 'DOCX' }],
  [/\/documents\/1\/file$/, Buffer.from(SAMPLE_DOCX, 'base64')],
  [/\/topics$/, [topic]],
  [/\/topics\/1$/, topic],
  [/\/topics\/1\/lesson$/, { state: 'READY', lesson }],
  [/\/topics\/1\/subtopics$/, [subtopicNode]],
  [/\/topics\/1\/items$/, page([summary])],
  [/\/topics\/1\/items\/subtopic-ids$/, [1]],
  [/\/topics\/1\/items\/next$/, { itemId: 1, position: 0 }],
  [/\/subtopics\/1$/, { id: 1, topicId: 1, name: 'Sample subtopic', sortOrder: 0, createdAt: AT, updatedAt: AT }],
  [/\/subtopics\/1\/items$/, page([summary])],
  [
    /\/subtopics\/search$/,
    [{ subtopicId: 1, name: 'Multithreading', path: 'Multithreading', topicId: 1, topicName: 'Sample topic', itemCount: 1 }],
  ],
  [/\/items\/search$/, { query: 'sample', ...page([{ ...summary, ...where, itemId: 1, snippet: [{ text: 'sample', match: true }] }]) }],
  [/\/items\/(saved|notes)$/, page([{ ...question, ...where, bookmarked: true, notesHtml: '<p>A note.</p>' }])],
  [/\/items\/1$/, item],
  [/\/items\/1\/explanation$/, null],
  [/\/discussions$/, { messages: [], remainingToday: 20 }],
  [/\/catalog\/preferred-roles$/, [1]],
  [/\/catalog\/topics\/1\/subtopics$/, [{ id: 1, name: 'Sample subtopic', children: [] }]],
  [/\/catalog\/roles$/, [{ id: 1, name: 'Sample track', topicCount: 1, ready: true }]],
  [/\/catalog\/tracks$/, [{ id: 1, name: 'Sample track', topicCount: 1 }]],
  [/\/catalog\/tracks\/1\/topics$/, [{ id: 1, trackId: 1, name: 'Sample catalog topic', subtopicCount: 1, questionCount: 1 }]],
  [
    /\/admin\/catalog\/visibility$/,
    [
      { id: 1, name: 'Sample track', visible: true, topics: [{ id: 1, name: 'Sample topic', visible: false, questionCount: 1 }] },
      { id: 2, name: 'New role', visible: false, topics: [] },
    ],
  ],
  [
    /\/admin\/catalog\/drafts\/pending$/,
    [
      {
        catalogSubtopicId: 1,
        role: 'Sample track',
        topic: 'Sample topic',
        name: 'Sample subtopic',
        questions: [
          {
            id: 1,
            question: 'What is a sample?',
            answer: 'An example.',
            difficulty: 'EASY',
            type: 'THEORY',
            options: [],
            draft: true,
            visible: true,
          },
        ],
      },
    ],
  ],
  [/\/admin\/catalog\/writing$/, []],
  [
    /\/admin\/catalog\/questions\/1$/,
    {
      id: 1,
      question: 'What is a sample?',
      answer: 'An example.',
      difficulty: 'EASY',
      type: 'MULTIPLE_CHOICE',
      options: ['A rule', 'An example'],
      correctOption: 0,
      draft: false,
      visible: true,
    },
  ],
  [
    /\/admin\/catalog\/questions$/,
    {
      totalItems: 1,
      items: [
        {
          id: 1,
          role: 'Sample track',
          topic: 'Sample topic',
          path: 'Sample part',
          question: 'What is a sample?',
          answer: 'An example.',
          draft: false,
        },
      ],
    },
  ],
  [
    /\/admin\/catalog\/subtopics$/,
    [
      {
        catalogSubtopicId: 1,
        role: 'Sample track',
        topic: 'Sample topic',
        path: 'Sample part',
        visible: true,
        pending: false,
        leaf: true,
        questions: 1,
      },
    ],
  ],
  [
    /\/admin\/catalog\/subtopics\/pending$/,
    [{ catalogSubtopicId: 2, role: 'Sample track', topic: 'Sample topic', name: 'New part', questions: 0 }],
  ],
  [/\/admin\/catalog\/explanations\/status$/, { state: 'IDLE', total: 0, completed: 0, failed: 0, missing: 0, questions: 1 }],
  [/\/admin\/catalog\/topics\/\d+\/coverage$/, []],
  [
    /\/admin\/catalog\/topics\/\d+\/content$/,
    [
      {
        catalogSubtopicId: 1,
        path: 'Sample subtopic',
        visible: true,
        questions: [
          {
            id: 1,
            question: 'What is a sample?',
            answer: 'An example.',
            difficulty: 'EASY',
            type: 'THEORY',
            options: [],
            draft: false,
            visible: true,
          },
        ],
      },
    ],
  ],
  [
    /\/admin\/ai\/prompts$/,
    [
      {
        key: 'SUBTOPIC_LESSON',
        name: 'Subtopic explanation',
        description: 'Sample use.',
        content: 'Explain the sample subtopic.',
        updatedAt: AT,
      },
    ],
  ],
  [
    /\/admin\/ai$/,
    {
      features: [{ feature: 'CHAT', label: 'AI chat', enabled: true }],
      dailyLimit: 300,
      usedToday: 1,
      topics: [{ topicId: 1, name: 'Sample topic', aiEnabled: true }],
    },
  ],
  [/\/admin\/reports$/, [{ id: 1, itemId: 1, title: 'What is a sample?', note: 'Looks wrong.', createdAt: AT }]],
  [/\/admin\/catalog\/topics\/\d+\/import-prompt$/, { prompt: 'Sample prompt', subtopics: 1 }],
  [
    /\/stats\/overview$/,
    {
      totalItems: 1,
      doneItems: 0,
      learningItems: 1,
      notStartedItems: 0,
      percentDone: 0,
      totalSubtopics: 1,
      completedSubtopics: 0,
      dueToday: 1,
      newItems: 0,
      reviewsToday: 0,
      currentStreakDays: 0,
      longestStreakDays: 1,
      topics: [{ id: 1, name: 'Sample topic', archived: false, ...counts, dueCount: 1, newCount: 0 }],
      reviewsPerDay: [{ date: '2026-01-15', reviewCount: 1, studySeconds: 3900 }],
    },
  ],
  [/\/stats\/activity$/, [{ date: '2026-01-15', reviewCount: 1, studySeconds: 3900 }]],
  [/\/stats\/weak-areas$/, [{ ...where, weakness: 60, signalCount: 2 }]],
  [/\/study-goal$/, { targetDate: '2026-03-01', daysLeft: 45, questionsLeft: 1, questionsPerDay: 1 }],
  [/\/sessions\/recent$/, [{ topicId: 1, topicName: 'Sample topic', updatedAt: AT }]],
  [/\/sessions\/resume$/, { topicId: 1, topicName: 'Sample topic', updatedAt: AT }],
  [
    /\/reviews\/due$/,
    {
      topicId: 1,
      dueCount: 1,
      newCount: 0,
      items: [{ ...item, subtopicName: 'Sample subtopic', status: 'LEARNING', reviewCount: 1, studySeconds: 3900 }],
    },
  ],
  [/\/practice$/, [attempt]],
  [/\/practice\/1$/, attempt],
  [/\/imports$/, []],
  [
    /\/settings\/llm\/usage$/,
    [
      {
        provider: 'GROQ',
        model: 'openai/gpt-oss-120b',
        requests: 5,
        failedRequests: 1,
        tokens: 1200,
        dailyLimit: 1000,
        remaining: 977,
        toldAt: AT,
        lastFailure: 'DAY_LIMIT',
        lastFailedAt: AT,
        pausedUntil: AT,
      },
    ],
  ],
  [
    /\/settings\/llm$/,
    {
      provider: 'GROQ',
      model: 'sample-model',
      baseUrl: 'https://example.invalid',
      enabled: true,
      saved: true,
      providers: [
        {
          provider: 'GROQ',
          defaultModel: 'sample-model',
          defaultBaseUrl: 'https://example.invalid',
          apiKeyRequired: true,
          apiKeyConfigured: true,
          enabled: true,
        },
      ],
    },
  ],
];

/** Answers every /api call. Returns the calls no stub matched, which a test expects to be empty. */
export async function stubApi(target: Page): Promise<string[]> {
  const unknown: string[] = [];
  await target.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== 'GET') {
      await route.fulfill({ json: path.endsWith('/topics') ? topic : {} });
      return;
    }
    const match = READS.find(([pattern]) => pattern.test(path));
    if (!match) {
      unknown.push(path);
    }
    const body = match?.[1];
    await route.fulfill(body === undefined || body === null ? { status: 204 } : Buffer.isBuffer(body) ? { body } : { json: body });
  });
  return unknown;
}

/** Script errors and console errors, from now on. */
export function collectErrors(target: Page): string[] {
  const errors: string[] = [];
  target.on('pageerror', (error) => errors.push(error.message));
  target.on('console', (message) => {
    // The trace recorder's own script is refused by the locked frame a Word file is drawn in.
    if (message.type() === 'error' && !message.text().startsWith("Blocked script execution in 'about:blank'")) {
      errors.push(message.text());
    }
  });
  return errors;
}

export const SCREENS = [
  '/dashboard',
  '/start',
  '/topics',
  '/topics/1',
  '/topics/1?view=questions',
  '/subtopics/1/study',
  '/saved',
  '/practice',
  '/practice/1',
  '/interview/1',
  '/notes',
  '/documents',
  '/documents/1',
  '/catalog',
  '/admin',
  '/admin/architecture',
  '/items/new?subtopicId=1',
  '/items/1/edit',
  '/items/1',
  '/study/1',
  '/import',
  '/search?q=sample',
  '/settings',
];

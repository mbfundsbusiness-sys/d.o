'use client';

import { notFound } from 'next/navigation';
import { ChatView } from '@/components/chat/chat-view';
import { FinancePanel } from '@/components/panels/finance-panel';
import { ScholarshipPanel } from '@/components/panels/scholarship-panel';
import { FreelancePanel } from '@/components/panels/freelance-panel';
import { ASSISTANT_NAV } from '@/lib/assistants/nav';

export default function AssistantPage({ params }: { params: { assistant: string } }) {
  const a = ASSISTANT_NAV.find((x) => x.key === params.assistant && x.key !== 'ea');
  if (!a) notFound();

  if (a.key === 'finance') {
    return (
      <ChatView
        assistant="finance"
        title="Finance"
        placeholder="Add a work day, move money into a pot, add a bill…"
        panelTitle="Money"
        Panel={FinancePanel}
        starters={['Work day Tuesday 08:00 to 16:30', 'How much have I earned this month?', 'How much should I set aside for tax?', 'Put £50 in a pot']}
      />
    );
  }

  if (a.key === 'scholarship') {
    return (
      <ChatView
        assistant="scholarship"
        title="Study"
        placeholder="Start a lesson, save notes from a video, or set a study goal…"
        panelTitle="Study"
        Panel={ScholarshipPanel}
        starters={['Teach me my next numerology lesson', 'What are my numbers today?', "Save notes from a Gary video I've watched", 'How should I test numerology on my trades?']}
      />
    );
  }

  return (
    <ChatView
      assistant="freelance"
      title="Freelance"
      placeholder="Ask about your notes, save a new note, or check BotCouncil…"
      panelTitle="Notes"
      Panel={FreelancePanel}
      starters={['Quiz me on breaker blocks', "What does today's number say, and what do my rules say?", 'How is BotCouncil doing?', 'Save a note: never trade the first hour after NFP']}
    />
  );
}

import { useEffect, useState } from 'react';

export function useCollapsedQuestion(shownQuestionId: string | undefined) {
  const [collapsedQuestionId, setCollapsedQuestionId] = useState<string | undefined>(undefined);

  useEffect(() => {
    setCollapsedQuestionId((current) => current === shownQuestionId ? current : undefined);
  }, [shownQuestionId]);

  const collapse = () => {
    setCollapsedQuestionId(shownQuestionId);
  };
  const expand = () => {
    setCollapsedQuestionId(undefined);
  };

  return {
    collapsed: shownQuestionId !== undefined && collapsedQuestionId === shownQuestionId,
    collapse,
    expand,
  };
}

"use client";

import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "../lib/utils";

type Props = {
  content: string;
  className?: string;
  forceLight?: boolean;
};

export function MarkdownPreview({ content, className, forceLight }: Props) {
  const base = forceLight ? "prose prose-sm max-w-none" : "prose prose-sm dark:prose-invert max-w-none";
  return (
    <div className={cn(base, className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </div>
  );
}


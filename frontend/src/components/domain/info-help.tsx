import { HelpCircle } from "@untitledui/icons";
import { Tooltip, TooltipTrigger } from "@/components/base/tooltip/tooltip";

interface InfoHelpProps {
  title?: string;
  text: string;
}

/** Accessible Untitled UI help icon tooltip trigger. */
export function InfoHelp({ title, text }: InfoHelpProps) {
  return (
    <Tooltip title={title ?? ""} description={text} delay={180}>
      <TooltipTrigger
        aria-label="Açıklama"
        className="inline-flex cursor-help items-center justify-center rounded-full text-fg-quaternary transition duration-100 ease-linear hover:text-fg-quaternary_hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        <HelpCircle className="size-4" />
      </TooltipTrigger>
    </Tooltip>
  );
}

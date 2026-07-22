"use client";

import * as React from "react";

import { Input } from "@/components/ui/input";
import {
  formatThaiDateTypingInput,
  thaiDateInputValue,
} from "@/lib/school-time";

type ThaiDateInputProps = Omit<
  React.ComponentProps<"input">,
  "defaultValue" | "type" | "value"
> & {
  defaultValue?: string | null;
};

export function ThaiDateInput({ defaultValue, ...props }: ThaiDateInputProps) {
  const [value, setValue] = React.useState(() => thaiDateInputValue(defaultValue));

  return (
    <Input
      {...props}
      autoComplete="off"
      inputMode="numeric"
      maxLength={10}
      pattern="[0-9๐-๙]{1,2}/[0-9๐-๙]{1,2}/[0-9๐-๙]{4}"
      placeholder="วว/ดด/พ.ศ."
      title="กรอกวันเกิดรูปแบบ วว/ดด/พ.ศ. เช่น 11/07/2556"
      type="text"
      value={value}
      onChange={(event) => setValue(formatThaiDateTypingInput(event.target.value))}
    />
  );
}

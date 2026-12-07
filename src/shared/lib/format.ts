const timeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "medium",
});

export const formatTime = (value: number | string): string => timeFormatter.format(new Date(value));

export const formatDateTime = (value: number | string): string =>
  dateTimeFormatter.format(new Date(value));

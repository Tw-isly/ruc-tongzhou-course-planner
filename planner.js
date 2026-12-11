"use strict";

const catalog = window.courseCatalog;
const days = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
const groups = [
  { id: "required", title: "本学期必选", open: true, note: "培养方案指定第 2 学期修读。以下列出通州清单中有教学班的课程。" },
  { id: "choice", title: "本学期的模块选项", open: false, note: "按模块要求选择即可。先核对已修课程和英语免修情况。" },
  { id: "flexible", title: "可在多学期选", open: true, note: "下方标注方案允许的学期或修读窗口。" },
  { id: "other", title: "其他可选课程", open: false, note: "通州清单中本期有班。后续具体开课学期请以教务系统为准。" },
];
const classes = new Map(catalog.flatMap((course) => course.classes.map((section) => {
  // The catalog can list the same course in different curriculum categories.
  const choiceKey = course.singleChoice ? `module:${course.name}`
    : `course:${section.courseName.normalize("NFKC").replace(/\s+/g, "")}`;
  return [section.id, { section, course, choiceKey }];
})));
const storageKey = "ruc-tongzhou-community-planner-2027-spring-v1";
const byId = (id) => document.getElementById(id);
const search = byId("course-search");
const week = byId("week");
const clear = byId("clear");
const list = byId("catalog-list");
const detail = byId("meeting-detail");
const board = document.querySelector(".board");
const boardScroll = document.querySelector(".board-scroll");
const periodRail = 44;
const minimumDayWidth = 88;
const minimumConcurrentWidth = 104;
const minimumPeriodHeight = 34;
const meetingGap = 3;
const groupElements = new Map();
const classInputs = new Map();

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function restoreSelection() {
  const restored = new Map();
  try {
    const prior = JSON.parse(localStorage.getItem(storageKey) || "[]");
    for (const id of Array.isArray(prior) ? prior : []) {
      const entry = classes.get(id);
      if (entry && !restored.has(entry.choiceKey)) restored.set(entry.choiceKey, id);
    }
  } catch {
    // Treat missing or invalid browser storage as an empty plan.
  }
  return restored;
}

const selected = restoreSelection();

function isSelected(id) {
  return selected.get(classes.get(id).choiceKey) === id;
}

function saveSelection() {
  try {
    localStorage.setItem(storageKey, JSON.stringify([...selected.values()]));
  } catch {
    // Browser storage can be disabled; the current page still works.
  }
}

function renderCourseCategories(groupBox, groupId, courseElements) {
  const categories = new Map();
  const branches = new Map();

  function categoryBox(collection, key, label, parent, style) {
    if (!collection.has(key)) {
      const box = element("details", `elective-category ${style}`);
      const summary = element("summary", "course-toggle");
      const count = element("span", "group-count");
      summary.append(element("strong", "course-name", label), count);
      box.append(summary);
      parent.append(box);
      collection.set(key, { box, count, courses: [] });
    }
    return collection.get(key);
  }

  for (const item of courseElements) {
    const source = item.course.category;
    const [name, ...path] = groupId === "other" ? source.split(" / ")
      : groupId === "flexible" && source === "公共体育" ? ["公共体育课"] : [];
    if (!name) {
      groupBox.append(item.courseBox);
      continue;
    }
    const category = categoryBox(categories, name, name, groupBox, "");
    category.courses.push(item);
    if (path.length) {
      const branch = categoryBox(
        branches, item.course.category, path.join(" · "), category.box, "elective-subcategory"
      );
      branch.courses.push(item);
      branch.box.append(item.courseBox);
    } else {
      category.box.append(item.courseBox);
    }
  }
  return [...categories.values(), ...branches.values()];
}

function renderCatalog() {
  const courseCount = new Set([...classes.values()].map(({ section }) => section.code)).size;
  byId("catalog-count").textContent = `${courseCount} 门 · ${classes.size} 个备选班`;
  for (const group of groups) {
    const groupBox = element("details", "course-group");
    groupBox.open = group.open;
    const heading = element("summary", "group-toggle");
    const count = element("span", "group-count");
    heading.append(element("strong", null, group.title), count);
    groupBox.append(heading, element("p", "group-note", group.note));
    const courseElements = [];

    for (const course of catalog.filter((course) => course.group === group.id)) {
      const courseBox = element("details", "course");
      const title = element("summary", "course-toggle");
      const identity = element("span");
      identity.append(element("span", "course-name", course.name), element("span", "course-sem", course.semester));
      const badge = element("span", "course-mark");
      title.append(identity, badge);
      const options = element("div", "class-list");
      const sectionElements = [];
      const variants = new Map();
      for (const section of course.classes) {
        const label = element("label", "class-check");
        const input = element("input");
        input.type = "checkbox";
        input.value = section.id;
        const copy = element("span", "class-copy");
        copy.append(
          element("strong", null, section.name),
          element("small", null, `${section.teacher.replaceAll(" / ", "、")} · ${section.credit} 学分`),
          element("small", null, section.timing)
        );
        const capacity = `已选/可选 ${section.capacity} · ${section.available ? `余 ${section.available}` : "暂无余量"}`;
        copy.append(element("small", section.available ? null : "class-warning", capacity));
        label.append(input, copy);
        const entry = {
          label, id: section.id,
          keywords: `${course.name} ${course.category} ${section.courseName} ${section.name} ${section.teacher} ${section.code} ${section.id}`.toLowerCase()
        };
        sectionElements.push(entry);
        if (course.singleChoice) {
          let variant = variants.get(section.courseName);
          if (!variant) {
            const box = element("details", "variant");
            const summary = element("summary", "course-toggle");
            const count = element("span", "course-mark");
            const rows = element("div", "variant-classes");
            summary.append(element("span", "course-name", section.courseName), count);
            box.append(summary, rows);
            options.append(box);
            variant = { box, count, rows, entries: [] };
            variants.set(section.courseName, variant);
          }
          variant.rows.append(label);
          variant.entries.push(entry);
        } else {
          options.append(label);
        }
        classInputs.set(section.id, input);
      }
      courseBox.append(title, element("p", "requirement-note", course.note), options);
      courseElements.push({ course, courseBox, sectionElements, badge, variants });
    }
    const categories = renderCourseCategories(groupBox, group.id, courseElements);
    if (courseElements.some(({ course }) => course.singleChoice && course.classes.some(({ id }) => isSelected(id)))) {
      groupBox.open = true;
    }
    groupElements.set(group.id, { groupBox, courseElements, categories, count, defaultOpen: groupBox.open });
    list.append(groupBox);
  }
  const noResults = element("p", "search-empty", "没有匹配的课程。试试课程简称、教师姓名或课程编号。");
  noResults.id = "search-empty";
  noResults.hidden = true;
  list.append(noResults);
}

function filterCatalog() {
  const query = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  let hits = 0;
  for (const { groupBox, courseElements, categories, count, defaultOpen } of groupElements.values()) {
    let visibleCount = 0;
    for (const { courseBox, sectionElements, variants } of courseElements) {
      let courseVisible = false;
      for (const { label, keywords } of sectionElements) {
        const matches = query.every((term) => keywords.includes(term));
        label.hidden = !matches;
        courseVisible ||= matches;
      }
      for (const { box, entries } of variants.values()) {
        box.hidden = entries.every(({ label }) => label.hidden);
      }
      courseBox.hidden = !courseVisible;
      if (courseVisible) visibleCount++;
    }
    for (const { box, count: categoryCount, courses } of categories) {
      const matches = new Set(courses.filter(({ courseBox }) => !courseBox.hidden).map(({ course }) => course.name)).size;
      box.hidden = matches === 0;
      box.open = matches > 0 && query.length > 0;
      categoryCount.textContent = `${matches} 门`;
    }
    groupBox.hidden = visibleCount === 0;
    groupBox.open = query.length > 0 || defaultOpen;
    count.textContent = `${visibleCount} 项`;
    hits += visibleCount;
  }
  byId("search-empty").hidden = hits > 0;
}

function updateChecked() {
  for (const { courseElements } of groupElements.values()) {
    for (const { badge, sectionElements, variants } of courseElements) {
      const count = sectionElements.filter(({ id }) => isSelected(id)).length;
      for (const { id } of sectionElements) {
        const input = classInputs.get(id);
        input.checked = isSelected(id);
        input.disabled = selected.has(classes.get(id).choiceKey) && !input.checked;
      }
      badge.textContent = count ? `已勾 ${count}` : `${sectionElements.length} 班`;
      for (const variant of variants.values()) {
        const chosen = variant.entries.some(({ id }) => isSelected(id));
        variant.count.textContent = chosen ? "已勾 1" : `${variant.entries.length} 班`;
      }
    }
  }
}

function buildWeek() {
  byId("day-head").append(element("div", null, "节次"));
  const grid = byId("grid");
  const periods = element("div", "period-column");
  for (let i = 1; i <= 14; i++) periods.append(element("div", "slot", String(i).padStart(2, "0")));
  grid.append(periods);
  const columns = days.map((day, index) => {
    const weekend = index > 4 ? "weekend" : "";
    byId("day-head").append(element("div", weekend, day));
    const column = element("div", `day-column ${weekend}`);
    for (let i = 1; i <= 14; i++) column.append(element("div", "slot"));
    grid.append(column);
    return column;
  });
  const maxWeek = Math.max(...[...classes.values()].flatMap(({section}) => section.meetings.map((meeting) => meeting.last)));
  week.add(new Option("全部周", "0"));
  for (let i = 1; i <= maxWeek; i++) week.add(new Option(`第 ${i} 周`, String(i)));
  return columns;
}

function displayedMeetings(chosenWeek) {
  return [...selected.values()].flatMap((id) => {
    const { course, section } = classes.get(id);
    return section.meetings
      .filter(({ first, last }) => !chosenWeek || (first <= chosenWeek && chosenWeek <= last))
      .map((meeting) => ({ ...meeting, course, section, conflict: false }));
  });
}

function meetingsOverlap(a, b) {
  return a.day === b.day && a.start <= b.end && b.start <= a.end && a.first <= b.last && b.first <= a.last;
}

function allocateLanes(meetings) {
  meetings.sort((a, b) => a.start - b.start || b.end - a.end || a.first - b.first);
  const clusters = [];
  let current;
  for (const meeting of meetings) {
    if (!current || meeting.start > current.end) {
      current = { end: meeting.end, lanes: [], meetings: [] };
      clusters.push(current);
    }
    for (const previous of current.meetings) {
      if (previous.section.id !== meeting.section.id && meetingsOverlap(previous, meeting)) {
        previous.conflict = true;
        meeting.conflict = true;
      }
    }
    const openLane = current.lanes.findIndex((end) => end < meeting.start);
    meeting.lane = openLane < 0 ? current.lanes.length : openLane;
    current.lanes[meeting.lane] = meeting.end;
    current.meetings.push(meeting);
    current.end = Math.max(current.end, meeting.end);
  }
  return clusters;
}

function weekLabel(meeting) {
  return meeting.first === meeting.last ? `第 ${meeting.first} 周` : `第 ${meeting.first}–${meeting.last} 周`;
}

function showMeeting(meeting) {
  const { course, section } = meeting;
  byId("meeting-title").textContent = section.name;
  const enrollment = `快照已选/可选 ${section.capacity} · ${section.available ? `余 ${section.available}` : "暂无余量"}`;
  byId("meeting-copy").textContent = [
    `${days[meeting.day]} · 第 ${meeting.start}–${meeting.end} 节 · ${weekLabel(meeting)} · ${meeting.place}`,
    `${section.teacher} · ${section.credit} 学分 · ${section.unit} · ${section.campus}`,
    `课程编号 ${section.code} · 教学班号 ${section.id} · ${enrollment}`,
    `${course.semester} · ${course.note}`,
  ].join("\n");
  detail.hidden = false;
  detail.open = true;
  detail.scrollIntoView({ block: "nearest" });
}

function fitTimetableRows() {
  let step = minimumPeriodHeight;
  for (const block of board.querySelectorAll(".meeting")) {
    const content = block.querySelector(".meeting-content");
    const style = getComputedStyle(block);
    const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    const borders = block.offsetHeight - block.clientHeight;
    const needed = content.offsetHeight + padding + borders + meetingGap * 2;
    step = Math.max(step, Math.ceil(needed / Number(block.dataset.periods)));
  }
  board.style.setProperty("--step", `${step}px`);
}

function renderWeek() {
  clear.disabled = selected.size === 0;
  const chosenWeek = Number(week.value);
  const meetings = displayedMeetings(chosenWeek);
  const courseCredits = new Map();
  for (const id of selected.values()) {
    const { section } = classes.get(id);
    courseCredits.set(section.code, section.credit);
  }
  const credits = [...courseCredits.values()].reduce((sum, credit) => sum + credit, 0);
  byId("selection-count").textContent = `已勾选 ${selected.size} 个教学班 · 共 ${credits} 学分`;
  const note = byId("board-note");
  if (!selected.size) note.textContent = "勾选左侧课程下的教学班，课表会显示上课节次、周次和地点。";
  else if (!meetings.length) note.textContent = "课表中的教学班在本周没有课。可切回全部周查看。";
  else note.textContent = "点击课表中的教学班，查看完整课程名称、教师和教学班信息。";
  detail.hidden = true;

  const dayClusters = days.map((_, day) => allocateLanes(meetings.filter((meeting) => meeting.day === day)));
  const dayWidths = dayClusters.map((clusters) => clusters.reduce(
    (width, { lanes }) => lanes.length > 1 ? Math.max(width, lanes.length * minimumConcurrentWidth) : width,
    minimumDayWidth
  ));
  const gridWidth = dayWidths.reduce((width, dayWidth) => width + dayWidth, periodRail);
  board.style.minWidth = `${gridWidth}px`;
  board.style.setProperty("--columns", [`${periodRail}px`, ...dayWidths.map((width) => `minmax(${width}px,1fr)`)].join(" "));

  columns.forEach((column, day) => {
    column.querySelectorAll(".meeting").forEach((block) => block.remove());
    for (const { lanes, meetings: cluster } of dayClusters[day]) {
      for (const meeting of cluster) {
        const { course, section, start, end, lane, place, conflict } = meeting;
        const tone = course.group === "choice" ? "other" : course.group;
        const block = element("button", `meeting ${tone}${conflict ? " conflict" : ""}`);
        const periods = end - start + 1;
        const location = place || "地点待定";
        block.type = "button";
        block.dataset.periods = periods;
        block.style.top = `calc(var(--step) * ${start - 1} + ${meetingGap}px)`;
        block.style.height = `calc(var(--step) * ${periods} - ${meetingGap * 2}px)`;
        block.style.left = `calc(${lane * 100 / lanes.length}% + 2px)`;
        block.style.width = `calc(${100 / lanes.length}% - 4px)`;
        block.title = `${section.name} · ${days[day]}第 ${start}–${end} 节 · ${weekLabel(meeting)} · ${location}${conflict ? " · 时间冲突" : ""}`;
        block.setAttribute("aria-label", block.title);
        const content = element("span", "meeting-content");
        content.append(
          element("strong", null, section.courseName),
          element("span", "meeting-place", location),
          element("span", "meeting-weeks", weekLabel(meeting))
        );
        block.append(content);
        block.addEventListener("click", () => showMeeting(meeting));
        column.append(block);
      }
    }
  });
  const conflictCount = new Set(meetings.filter((meeting) => meeting.conflict).map(({ section }) => section.id)).size;
  const conflictBadge = byId("conflicts");
  conflictBadge.hidden = conflictCount === 0;
  conflictBadge.textContent = conflictCount ? `${conflictCount} 个教学班时间冲突` : "";
  fitTimetableRows();
}

renderCatalog();
const columns = buildWeek();
filterCatalog();
updateChecked();
renderWeek();

let boardWidth = boardScroll.clientWidth;
new ResizeObserver(() => {
  const width = boardScroll.clientWidth;
  if (width === boardWidth) return;
  boardWidth = width;
  fitTimetableRows();
}).observe(boardScroll);

list.addEventListener("change", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !classes.has(input.value)) return;
  const { choiceKey } = classes.get(input.value);
  if (input.disabled) {
    updateChecked();
    return;
  }
  if (input.checked) selected.set(choiceKey, input.value);
  else selected.delete(choiceKey);
  saveSelection();
  updateChecked();
  renderWeek();
});

search.addEventListener("input", filterCatalog);
week.addEventListener("change", renderWeek);
clear.addEventListener("click", () => {
  selected.clear();
  saveSelection();
  updateChecked();
  renderWeek();
  week.focus();
});

export default function Neighborhood() {
  return (
    <svg
      className="neighborhood"
      role="img"
      aria-label="A home with rooftop solar panels at sunrise"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 800 365"
      fill="none"
    >
      <defs>
        <g id="tree">
          <path d="M0 0C-59 2-13-144 0-142S53 3 0 0" fill="var(--window)" />
          <path
            d="M0 15V-110M0-55l-13-20M0-36l13-21"
            stroke="var(--charcoal)"
            strokeWidth="3"
          />
        </g>
        <g id="pane">
          <path
            d="M0 0h50l16 24H16Z"
            fill="var(--window)"
            stroke="var(--glass)"
            strokeWidth="1.5"
          />
          <path d="M25 0l16 24M8 12h50" stroke="var(--glass)" />
        </g>
        <g id="panes">
          <use href="#pane" />
          <use href="#pane" x="52" />
          <use href="#pane" x="104" />
          <use href="#pane" x="156" />
        </g>
      </defs>
      <circle cx="477" cy="128" r="110" fill="var(--orange)" />
      <path
        d="M65 146h167m-122-12h84m314-26h142m-109-12h81"
        stroke="var(--on-dark)"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        d="M263 37q15-4 24 10 4-15 21-18m-90 39q12-3 18 7 3-10 14-13M660 44q12-3 18 7 3-10 14-13"
        stroke="var(--ink)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M0 255Q134 96 322 170T800 168V310H0Z" fill="var(--sky)" />
      <path
        d="M0 232Q85 169 223 223T537 200T800 185V316H0"
        fill="var(--hill)"
      />
      <path d="M0 281Q190 208 354 244T800 225V334H0" fill="var(--ridge)" />
      <use href="#tree" transform="translate(600 268) scale(1.2)" />
      <use href="#tree" transform="translate(648 283) scale(.78)" />
      <use href="#tree" transform="translate(122 273) scale(.94)" />
      <use href="#tree" transform="translate(82 290) scale(.59)" />
      <path d="M178 177h394v116H178z" fill="var(--siding)" />
      <path d="M178 190l81-110 86 110v103H178" fill="var(--cream)" />
      <path d="M259 80h255l85 112H345Z" fill="var(--charcoal)" />
      <path
        d="M157 191 258 75h257l87 116M259 76l89 115"
        stroke="var(--charcoal)"
        strokeWidth="10"
        strokeLinejoin="round"
      />
      <use href="#panes" x="292" y="92" />
      <use href="#panes" x="310" y="119" />
      <use href="#panes" x="328" y="146" />
      <path d="M234 209h48v84h-48zM378 212h151v54H378Z" fill="var(--window)" />
      <path
        d="M429 212v54m50-54v54M378 238h151"
        stroke="var(--cream)"
        strokeWidth="5"
      />
      <circle cx="270" cy="253" r="3" fill="var(--orange)" />
      <circle cx="261" cy="161" r="15" fill="var(--orange)" />
      <path
        d="M10 318Q29 280 59 292Q92 224 144 269Q204 228 221 293H499Q525 245 556 262Q583 215 631 265Q684 231 704 281Q749 253 794 318Z"
        fill="var(--window)"
      />
      <path
        d="M0 317Q197 290 318 314T800 302Q566 390 0 317"
        fill="var(--charcoal)"
      />
      <path d="M237 292h44l117 47-110-13Z" fill="var(--siding)" />
      <path
        d="M135 308l-13-35m14 34 10-22m473 21 7-26m-10 26-12-18"
        stroke="var(--orange)"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  )
}

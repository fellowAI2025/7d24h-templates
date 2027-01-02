% ametsoc.cls - written by 7D24H, CC0-1.0.
% Loads the official class ametsocV6.2.cls, unchanged: a template cannot name
% a class with a dot. Before you submit, you may write
% \documentclass{ametsocV6.2} in main.tex; the result is the same.
\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{ametsoc}[2027/01/01 loads ametsocV6.2]
\LoadClassWithOptions{ametsocV6.2}
% The LaTeX kernel's superscript: with an older newtxtext the affiliation
% marks of \aff are set on the line.
\DeclareRobustCommand*\textsuperscript[1]{\@textsuperscript{\selectfont#1}}
\def\@textsuperscript#1{{\m@th\ensuremath{^{\mbox{\fontsize\sf@size\z@#1}}}}}
\endinput

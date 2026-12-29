export const ActivityBar = 1

export const Edit = 2

export const Editor = 3

export const Explorer = 4

export const File = 5

export const Go = 6

export const Help = 7

export const ManageExtension = 8

export const OpenRecent = 9

export const Run = 10

export const Selection = 11

export const Settings = 12

export const Tab = 13

export const Terminal = 14

export const TitleBar = 15

export const View = 16

export const ActivityBarAdditionalViews = 17

export const Search = 18

export const EditorImage = 19

export const ExtensionDetailReadme = 20

export const SimpleBrowser = 21

export const SourceControl = 22

export const Problems = 23

export const Main = 24

export const ProblemsFilter = 25

export const KeyBindingsTable = 26

export const E2eTests = 27

export const DiffView = 28

export const ProcessExplorer = 29

export const ExtensionView = 30

export const StatusBar = 31

export const SimpleBrowserTab = 32

export const SimpleBrowserToolbar = 33

export const SimpleBrowserDownloads = 34

export const Workers = 35

export const TerminalTab = 36

export const References = 37

export const isSimpleBrowserChromeMenu = (id) => {
  return id === SimpleBrowserTab || id === SimpleBrowserToolbar || id === SimpleBrowserDownloads
}

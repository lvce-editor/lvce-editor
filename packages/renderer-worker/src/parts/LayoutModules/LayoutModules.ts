import * as LayoutKeys from '../LayoutKeys/LayoutKeys.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'

export interface LayoutModule {
  readonly kHeight: string
  readonly kId: string
  readonly kLeft: string
  readonly kReady: string
  readonly kTop: string
  readonly kVisible: string
  readonly kWidth: string
  readonly moduleId: string
}

export const Main: LayoutModule = {
  kHeight: LayoutKeys.MainHeight,
  kId: 'mainId',
  kLeft: LayoutKeys.MainLeft,
  kReady: 'mainVisible',
  kTop: LayoutKeys.MainTop,
  kVisible: LayoutKeys.MainVisible,
  kWidth: LayoutKeys.MainWidth,
  moduleId: ViewletModuleId.Main,
}

export const ActivityBar: LayoutModule = {
  kHeight: LayoutKeys.ActivityBarHeight,
  kId: 'activityBarId',
  kLeft: LayoutKeys.ActivityBarLeft,
  kReady: 'activityBarVisible',
  kTop: LayoutKeys.ActivityBarTop,
  kVisible: LayoutKeys.ActivityBarVisible,
  kWidth: LayoutKeys.ActivityBarWidth,
  moduleId: ViewletModuleId.ActivityBar,
}

export const SideBar: LayoutModule = {
  kHeight: LayoutKeys.SideBarHeight,
  kId: 'sideBarId',
  kLeft: LayoutKeys.SideBarLeft,
  kReady: 'sideBarVisible',
  kTop: LayoutKeys.SideBarTop,
  kVisible: LayoutKeys.SideBarVisible,
  kWidth: LayoutKeys.SideBarWidth,
  moduleId: ViewletModuleId.SideBar,
}

export const SecondarySideBar: LayoutModule = {
  kHeight: LayoutKeys.SecondarySideBarHeight,
  kId: 'secondarySideBarId',
  kLeft: LayoutKeys.SecondarySideBarLeft,
  kReady: 'secondarySideBarVisible',
  kTop: LayoutKeys.SecondarySideBarTop,
  kVisible: LayoutKeys.SecondarySideBarVisible,
  kWidth: LayoutKeys.SecondarySideBarWidth,
  moduleId: ViewletModuleId.SecondarySideBar,
}

export const TitleBar: LayoutModule = {
  kHeight: LayoutKeys.TitleBarHeight,
  kId: 'titleBarId',
  kLeft: LayoutKeys.TitleBarTop,
  kReady: 'titleBarVisible',
  kTop: LayoutKeys.TitleBarTop,
  kVisible: LayoutKeys.TitleBarVisible,
  kWidth: LayoutKeys.TitleBarWidth,
  moduleId: ViewletModuleId.TitleBar,
}

export const StatusBar: LayoutModule = {
  kHeight: LayoutKeys.StatusBarHeight,
  kId: 'statusBarId',
  kLeft: LayoutKeys.StatusBarLeft,
  kReady: 'statusbarVisible',
  kTop: LayoutKeys.StatusBarTop,
  kVisible: LayoutKeys.StatusBarVisible,
  kWidth: LayoutKeys.StatusBarWidth,
  moduleId: ViewletModuleId.StatusBar,
}

export const Panel: LayoutModule = {
  kHeight: LayoutKeys.PanelHeight,
  kId: 'panelId',
  kLeft: LayoutKeys.PanelLeft,
  kReady: 'panelVisible',
  kTop: LayoutKeys.panelTop,
  kVisible: LayoutKeys.PanelVisible,
  kWidth: LayoutKeys.PanelWidth,
  moduleId: ViewletModuleId.Panel,
}

export const Preview: LayoutModule = {
  kHeight: LayoutKeys.PreviewHeight,
  kId: 'previewId',
  kLeft: LayoutKeys.PreviewLeft,
  kReady: 'previewVisible',
  kTop: LayoutKeys.PreviewTop,
  kVisible: LayoutKeys.PreviewVisible,
  kWidth: LayoutKeys.PreviewWidth,
  moduleId: ViewletModuleId.Preview,
}

export const SecondaryPreview: LayoutModule = {
  kHeight: LayoutKeys.SecondaryPreviewHeight,
  kId: 'secondaryPreviewId',
  kLeft: LayoutKeys.SecondaryPreviewLeft,
  kReady: 'secondaryPreviewVisible',
  kTop: LayoutKeys.SecondaryPreviewTop,
  kVisible: LayoutKeys.SecondaryPreviewVisible,
  kWidth: LayoutKeys.SecondaryPreviewWidth,
  moduleId: ViewletModuleId.SecondaryPreview,
}
